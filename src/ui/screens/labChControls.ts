// 「表示」のポップアップのオシロの行(T386): 縦軸の切り替え「OUT と同じ / CH ごと」と、CH ごとの目盛り・上下の移動。
import { h } from '../dom';
import type { GraphGeometry } from '../graph';
import { holdRepeat } from '../holdRepeat';
import { formatDiv, setChScale, VOLT_DIVS } from '../labView';
import type { GraphMode } from '../labView';
import { moveScale, zoomScale } from '../scopeScale';
import type { ChScale } from '../scopeScale';
import type { LabScope } from './labScope';

export interface LabChControls {
  rows: HTMLElement[];
  /** 表示の状態・線に合わせる。行の出し入れがあれば true(ポップアップを置き直す)。 */
  sync(): boolean;
}

export function createLabChControls(scope: LabScope, mode: () => GraphMode, geometry: () => GraphGeometry | null): LabChControls {
  /** 線がちょうど収まる目盛りと位置(線がなければ null)。 */
  const fit = (c: 0 | 1): ChScale | null => geometry()?.scopeFit?.(c) ?? null;
  const row = (name: string, ...children: HTMLElement[]): HTMLElement => {
    const el = h('div', { class: 'lab-view-row' }, h('span', { class: 'lab-view-name' }, name), ...children);
    el.hidden = true;
    return el;
  };
  const btn = (cls: string, label: string, aria?: string): HTMLButtonElement =>
    h('button', { class: `btn lab-view-step${cls}`, type: 'button', ...(aria ? { 'aria-label': aria } : {}) }, label);

  const axisBtns = ([['out', 'OUT と同じ'], ['own', 'CH ごと']] as const).map(([k, text]) => {
    const b = btn(' lab-view-choice', text);
    b.dataset.value = k;
    b.addEventListener('click', () => scope.set({ ...scope.get(), chAxis: k }));
    return [k, b] as const;
  });
  const axisRow = row('オシロ', ...axisBtns.map(([, b]) => b));

  const channels = ([0, 1] as const).map((c) => {
    const current = (): ChScale | null => scope.get().ch[c] ?? fit(c);
    // ボタンを押すと、その時の値から手で決めた値になる
    const change = (f: (s: ChScale) => ChScale): void => {
      const s = current();
      if (s) scope.set(setChScale(scope.get(), c, f(s)));
    };
    const name = `CH${c + 1}`;
    const minus = btn('', '−', `${name} の電圧を粗く`);
    const plus = btn('', '＋', `${name} の電圧を細かく`);
    const up = btn('', '↑', `${name} の線を上へ`);
    const down = btn('', '↓', `${name} の線を下へ`);
    const text = h('span', { class: 'lab-view-value', 'aria-live': 'polite' });
    minus.addEventListener('click', () => change((s) => zoomScale(s, -1)));
    plus.addEventListener('click', () => change((s) => zoomScale(s, 1)));
    holdRepeat(up, () => change((s) => moveScale(s, 1)));
    holdRepeat(down, () => change((s) => moveScale(s, -1)));
    const el = row(name, minus, text, plus, h('span', { class: 'lab-view-pan' }, up, down));
    const sync = (): void => {
      el.hidden = mode() !== 'wave' || scope.get().chAxis !== 'own' || !fit(c);
      const s = current();
      if (!s) return;
      text.textContent = formatDiv(s.div, 'V');
      minus.disabled = s.div >= VOLT_DIVS[VOLT_DIVS.length - 1] * (1 - 1e-9);
      plus.disabled = s.div <= VOLT_DIVS[0] * (1 + 1e-9);
    };
    return { el, sync };
  });

  const rows = [axisRow, ...channels.map((ch) => ch.el)];
  const shown = (): string => rows.map((r) => r.hidden).join();
  return {
    rows,
    sync() {
      const before = shown();
      axisRow.hidden = mode() !== 'wave' || !(fit(0) || fit(1));
      axisBtns.forEach(([k, b]) => b.setAttribute('aria-pressed', String(scope.get().chAxis === k)));
      channels.forEach((ch) => ch.sync());
      return before !== shown();
    },
  };
}
