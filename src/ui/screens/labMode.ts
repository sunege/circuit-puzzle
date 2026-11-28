// 実験室(T72)の信号源ポップアップ。波の形・大きさ・速さを選ぶと、選ぶたびに onPick を呼ぶ。
import { LAB_AMPLITUDES, LAB_HZS } from '../../stages/lab';
import type { SourceParams, Wave } from '../../sim/types';
import { h } from '../dom';
import { formatHertz } from '../format';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';

const WAVE_CHOICES: readonly { wave: Wave; label: string }[] = [
  { wave: 'sine', label: '正弦' },
  { wave: 'square', label: '方形' },
  { wave: 'triangle', label: '三角' },
];

/** 1 行ぶんの選択肢(見出し + 横に並んだボタン)。選ばれているものに aria-pressed を付ける。 */
export function choiceRow<T>(title: string, choices: readonly { value: T; label: string }[], isOn: (v: T) => boolean, onPick: (v: T) => void): HTMLElement {
  const buttons = choices.map((c) => {
    const b = h('button', { class: 'lab-chip', type: 'button', 'aria-pressed': String(isOn(c.value)) }, c.label);
    b.addEventListener('click', () => {
      onPick(c.value);
      sync();
    });
    return { b, c };
  });
  const sync = (): void => buttons.forEach(({ b, c }) => b.setAttribute('aria-pressed', String(isOn(c.value))));
  return h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, title), h('div', { class: 'lab-chips' }, ...buttons.map((x) => x.b)));
}

/** 信号源の設定シート。current は今の設定(offset・extra は選べないので保つ)。 */
export function openLabSource(host: HTMLElement, current: SourceParams, onPick: (next: SourceParams) => void): Sheet {
  let cur: SourceParams = { ...current };
  const set = (patch: Partial<SourceParams>): void => {
    cur = { ...cur, ...patch };
    onPick(cur);
  };
  const body = h(
    'div',
    { class: 'lab-source' },
    choiceRow('波の形', WAVE_CHOICES.map((c) => ({ value: c.wave, label: c.label })), (w) => (cur.wave ?? 'sine') === w, (wave) => set({ wave })),
    choiceRow('大きさ', LAB_AMPLITUDES.map((a) => ({ value: a, label: `${a} V` })), (a) => cur.amplitude === a, (amplitude) => set({ amplitude })),
    choiceRow('速さ', LAB_HZS.map((f) => ({ value: f, label: formatHertz(f) })), (f) => cur.hz === f, (hz) => set({ hz })),
  );
  return openSheet(host, { title: '信号源', className: 'lab-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
