import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { updateSave } from '../state';
import type { AppStore } from '../state';

/** はじめての案内のカード(T279)。授業で使うことを優先し、進め方は縛らない短い説明だけ。 */
export const INTRO_CARDS: readonly { title: string; text: string }[] = [
  {
    title: 'パズル',
    text: '目標の波形と同じ出力を、手持ちの部品で回路を組んで作ります。ステージをクリアすると次が開きます。困ったら「ヒント」。',
  },
  {
    title: '学ぶ',
    text: '電気の基本から、図と動く回路で少しずつ学べます。パズルのヒントからも開けます。',
  },
  {
    title: '実験室',
    text: '部品を自由に置いて、波形・FFT・音で確かめる場所です(右上の 🔬)。クリアしたステージの回路例も開けます。',
  },
];

/** カードの下の点(●○○)。 */
export function introDots(index: number, total = INTRO_CARDS.length): string {
  return Array.from({ length: total }, (_, i) => (i === index ? '●' : '○')).join('');
}

/**
 * はじめての案内を最初のカードから出す。カードごとにシートを開き直す。
 * 「とばす」「はじめる」・外側のタップ・Esc のどれで閉じても `introSeen` を保存する。
 */
export function openIntroSheet(host: HTMLElement, store: AppStore): { close(): void } {
  let current: Sheet | null = null;
  const markSeen = (): void => updateSave(store, (s) => (s.introSeen ? s : { ...s, introSeen: true }));
  const show = (index: number): void => {
    const card = INTRO_CARDS[index];
    const last = index === INTRO_CARDS.length - 1;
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
  return { close: () => current?.close() };
}
