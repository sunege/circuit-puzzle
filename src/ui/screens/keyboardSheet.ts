// 鍵盤の設定シート(T283): 波の形と「測定で押す音」。開いている間の変更は履歴に 1 件にまとめる。
import { DEFAULT_KEYBOARD_PARAMS, KEYBOARD_AMPLITUDE, KEY_NOTES, keyNoteOf } from '../../board/keyboard';
import { setPartParams } from '../../board/model';
import type { SourceParams } from '../../sim/types';
import { formatHertz } from '../format';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { pushBoard, replaceBoard } from '../state';
import type { AppStore } from '../state';
import { waveIcon } from '../waveIcons';
import type { KeyboardWave } from '../waveIcons';
import { choiceRow } from './labMode';

export const KEYBOARD_WAVES: readonly { wave: KeyboardWave; label: string }[] = [
  { wave: 'square', label: '方形波' },
  { wave: 'triangle', label: '三角波' },
  { wave: 'saw', label: 'のこぎり波' },
  { wave: 'sine', label: '正弦波' },
];

export function openKeyboardSheet(host: HTMLElement, store: AppStore, partId: string): Sheet | null {
  const part = store.getState().play?.history.present.parts.find((p) => p.id === partId);
  if (!part || part.type !== 'keyboard') return null;
  let cur: SourceParams = { ...DEFAULT_KEYBOARD_PARAMS, ...part.params, amplitude: KEYBOARD_AMPLITUDE };
  let pushed = false;
  const apply = (patch: Partial<SourceParams>): void => {
    cur = { ...cur, ...patch };
    const board = store.getState().play?.history.present;
    if (!board) return;
    const edited = setPartParams(board, partId, cur);
    if (edited === board) return;
    if (pushed) replaceBoard(store, edited);
    else pushBoard(store, edited);
    pushed = true;
  };
  // 一覧にない今の高さ(読み込んだ回路の 1000 Hz など)も、選ばれた項目として先頭に出す
  const now = cur.hz;
  const hzChoices = [
    ...(keyNoteOf(now) ? [] : [{ value: now, label: formatHertz(now) }]),
    // 音の名前と高さを 2 行にする
    ...KEY_NOTES.map((n) => ({ value: n.hz, label: h('span', { class: 'lab-key-note' }, n.name, h('br'), formatHertz(Math.round(n.hz))) })),
  ];
  const octaveStarts = new Set(KEY_NOTES.filter((n) => n.name.startsWith('ド')).map((n) => n.hz));
  const body = h(
    'div',
    { class: 'lab-source lab-grid', style: '--lab-cols: 4' },
    choiceRow('波の形', KEYBOARD_WAVES.map((c) => ({ value: c.wave, label: waveIcon(c.wave), name: c.label })), (w) => (cur.wave ?? 'saw') === w, (wave) => apply({ wave })),
    choiceRow('測定で押す音', hzChoices, (f) => Math.abs(cur.hz - f) <= f * 1e-9, (hz) => apply({ hz }), (f) => octaveStarts.has(f)), // オクターブごとに行を改める
    h('p', { class: 'lab-note' }, '▶ 出力・▶ 発音では、この音を観測時間の 60 % まで押した形で計算します。'),
  );
  return openSheet(host, { title: '鍵盤', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
