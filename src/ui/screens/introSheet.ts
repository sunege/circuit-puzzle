import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { updateSave } from '../state';
import type { AppStore } from '../state';

/** はじめての案内のカード(T279)。授業で使うことを優先し、進め方は縛らない短い説明だけ。 */
export const INTRO_CARDS: readonly { title: string; text: string; targets: readonly string[] }[] = [
  {
    title: '回路パズルへようこそ',
    targets: [],
    text: 'このアプリは、目標の信号を出す回路を作るパズルです。部品をつないで、目標と同じ信号が出たら成功です。',
  },
  {
    title: 'パズル',
    targets: ['.home-tabs .home-tab:first-child'],
    text: 'ステージをクリアすると次が開きます。困ったら「ヒント」。',
  },
  {
    title: '学ぶ',
    targets: ['.home-tabs .home-tab:last-child'],
    text: '電気の基本から、図と動く回路で少しずつ学べます。パズルのヒントからも開けます。',
  },
  {
    title: '実験室',
    targets: ['[data-action="open-lab"]', 'button[aria-label="設定"]'],
    text: '部品を自由に置いて、波形・FFT・音で確かめる場所です(右上の基板の絵のボタン)。クリアしたステージの回路例も開けます。',
  },
];

/** カードの下の点(●○○○)。 */
export function introDots(index: number, total = INTRO_CARDS.length): string {
  return Array.from({ length: total }, (_, i) => (i === index ? '●' : '○')).join('');
}

/**
 * はじめての案内を最初のカードから出す。カードごとにシートを開き直す。
 * 「とばす」「はじめる」・外側のタップ・Esc のどれで閉じても `introSeen` を保存する。
 */
export function openIntroSheet(host: HTMLElement, store: AppStore): { close(): void } {
  let current: Sheet | null = null;
  let spots: HTMLElement[] = [];
  /** 説明している場所の強調を外す。 */
  const clearSpots = (): void => {
    for (const el of spots) el.classList.remove('intro-spot');
    spots = [];
  };
  const markSeen = (): void => {
    clearSpots();
    updateSave(store, (s) => (s.introSeen ? s : { ...s, introSeen: true }));
  };
  const show = (index: number): void => {
    const card = INTRO_CARDS[index];
    const last = index === INTRO_CARDS.length - 1;
    // 説明に出てくるボタンを強調する(host の画面の中から探す)
    clearSpots();
    spots = card.targets.flatMap((q) => Array.from(host.querySelectorAll<HTMLElement>(q)));
    for (const el of spots) el.classList.add('intro-spot');
    const body: Node[] = [
      h('p', { class: 'sheet-text intro-text' }, card.text),
      h('p', { class: 'intro-dots', role: 'img', 'aria-label': `${index + 1} / ${INTRO_CARDS.length}` }, introDots(index)),
    ];
    if (last) body.push(h('p', { class: 'intro-note' }, '⚙ の「使い方」で、もう一度見られます。'));
    current = openSheet(host, {
      title: card.title,
      className: 'intro-sheet',
      body,
      actions: [
        { label: 'とばす', onClick: markSeen },
        { label: last ? 'はじめる' : '次へ', primary: true, onClick: () => (last ? markSeen() : show(index + 1)) },
      ],
      onDismiss: markSeen,
    });
  };
  show(0);
  return {
    close: () => {
      clearSpots();
      current?.close();
    },
  };
}
