// 「表示」ポップアップの、周波数特性のときだけ出す設定(T131): 入力・範囲・周波数の軸・位相を出す。
import { SWEEP_RANGES } from '../../stages/labSweep';
import { h } from '../dom';
import type { LabGraphView } from '../labView';
import type { LabScope } from './labScope';
import type { LabSweep } from './labSweep';

export interface BodeControls {
  el: HTMLElement;
  /** 表示の状態・信号源が変わった(中身と押した印を合わせる)。 */
  sync(): void;
}

export function createBodeControls(scope: LabScope, sweep: LabSweep): BodeControls {
  const el = h('div', { class: 'lab-bode-body' });
  el.hidden = true;
  const view = (): LabGraphView => scope.get();
  const set = (v: Partial<LabGraphView>): void => scope.set({ ...view(), ...v });
  const row = (name: string, ...children: HTMLElement[]): HTMLElement => h('div', { class: 'lab-view-row' }, h('span', { class: 'lab-view-name' }, name), ...children);
  const choice = (label: string, pressed: boolean, onClick: () => void): HTMLButtonElement => {
    const b = h('button', { class: 'btn lab-view-step lab-view-choice', type: 'button', 'aria-pressed': String(pressed) }, label);
    b.addEventListener('click', onClick);
    return b;
  };
  return {
    el,
    sync() {
      const v = view();
      const sources = sweep.sources();
      const input = Math.min(Math.max(v.sweepInput, 0), Math.max(0, sources.length - 1));
      el.replaceChildren(
        row('入力', ...sources.map((s, i) => choice(s.name, i === input, () => set({ sweepInput: i })))),
        ...(sources[input] && !sources[input].sine ? [h('p', { class: 'lab-bode-note' }, '正弦波にして測ります')] : []),
        row('範囲', ...SWEEP_RANGES.map((r, i) => choice(r.label, i === v.sweepRange, () => set({ sweepRange: i })))),
        row('軸', choice('対数', v.bodeAxis === 'log', () => set({ bodeAxis: 'log' })), choice('線形', v.bodeAxis === 'lin', () => set({ bodeAxis: 'lin' }))),
        row('位相', choice(v.bodePhase ? '出す' : '出さない', v.bodePhase, () => set({ bodePhase: !v.bodePhase }))),
      );
    },
  };
}
