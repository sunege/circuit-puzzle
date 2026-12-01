// グラフの目盛りと格子(graph.ts から分けた)。実験室の拡大(T126)では、横 10 目盛り・縦 8 目盛りの薄い格子にする。
import { s } from './board/svg';
import { niceTicks } from './graphAxis';
import type { TimeWindow } from './graphRange';
import { TIME_GRID } from './labView';

export interface GridInput {
  /** 描画の枠(y0 が下端、y1 が上端)と svg の高さ。 */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  H: number;
  /** 縦軸の範囲(表示の単位)と目盛り。 */
  lo: number;
  hi: number;
  yTicks: readonly number[];
  /** 縦が V/div で固定(T126)。格子は薄く、文字は 1 本おき。 */
  yFixed: boolean;
  win: TimeWindow;
  xAt(t: number): number;
  /** 時間軸を ms で書く(実験室で観測時間が 1 s 未満。T92)。 */
  inMs: boolean;
  unitLabel: string;
  /** 時間の拡大中の div [s](T126)。あれば 10 目盛りの縦の薄い格子と、両端・中央の時刻。 */
  timeDiv: number | null;
}

export function fmtTick(v: number): string {
  return String(Number(v.toPrecision(3)));
}

/** 拡大中の時刻の文字。小数の桁は div に合わせる(1 ms/div なら 3 桁)。 */
export function zoomTimeLabel(t: number, div: number, inMs: boolean): string {
  const k = inMs ? 1000 : 1;
  const digits = Math.min(6, Math.max(0, Math.ceil(-Math.log10(div * k) - 1e-9)));
  return (t * k).toFixed(digits);
}

/** 目盛り・格子・単位を svg に足す。 */
export function appendGrid(svg: SVGSVGElement, g: GridInput): void {
  const { x0, x1, y0, y1, lo, hi } = g;
  const grid = s('g', { class: 'g-grid' });
  g.yTicks.forEach((t, i) => {
    const y = y0 - ((y0 - y1) * (t - lo)) / (hi - lo);
    const zero = Math.abs(t) < (hi - lo) * 1e-9;
    grid.append(s('line', { class: zero ? 'g-zero' : `g-line${g.yFixed ? ' div' : ''}`, x1: x0, x2: x1, y1: y, y2: y }));
    if (!g.yFixed || i % 2 === 0) {
      grid.append(s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, fmtTick(t)));
    }
  });
  const { t0, t1 } = g.win;
  if (g.timeDiv !== null) {
    for (let i = 1; i < TIME_GRID; i++) {
      const x = x0 + ((x1 - x0) * i) / TIME_GRID;
      grid.append(s('line', { class: 'g-line v div', x1: x, x2: x, y1, y2: y0 }));
    }
    const labels: [number, number, string][] = [
      [t0, x0, 'start'],
      [(t0 + t1) / 2, (x0 + x1) / 2, 'middle'],
      [t1, x1, 'end'],
    ];
    for (const [t, x, anchor] of labels) {
      grid.append(s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': anchor }, zoomTimeLabel(t, g.timeDiv, g.inMs)));
    }
  } else {
    for (const t of niceTicks(t0, t1, 5)) {
      const x = g.xAt(t);
      grid.append(
        s('line', { class: 'g-line v', x1: x, x2: x, y1, y2: y0 }),
        s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': 'middle' }, fmtTick(g.inMs ? t * 1000 : t)),
      );
    }
  }
  grid.append(
    s('text', { class: 'g-unit', x: x0 - 5, y: y1 - 8, 'text-anchor': 'end' }, g.unitLabel),
    s('text', { class: 'g-unit', x: x1, y: g.H - 2, 'text-anchor': 'end' }, g.inMs ? 'ms' : 's'),
  );
  svg.append(grid);
}

export interface RightAxisInput {
  /** 枠の右端と上下端(y0 が下端)。 */
  x1: number;
  y0: number;
  y1: number;
  /** 右の軸の範囲(表示の単位)と目盛り。 */
  lo: number;
  hi: number;
  ticks: readonly number[];
  unitLabel: string;
  /** この軸で描くプローブの番号(数値と単位をその線の色にする)。 */
  probe: number;
}

/** 右の縦軸(T155。電圧と電流を混ぜた面の mA)。枠の右の外に短い目盛りと数値・単位を出す。横の目盛り線は引かない。 */
export function appendRightAxis(svg: SVGSVGElement, a: RightAxisInput): void {
  const { x1, y0, y1, lo, hi } = a;
  const cls = `g-axis-r probe-${a.probe}`;
  const axis = s('g', { class: 'g-grid' });
  for (const t of a.ticks) {
    const y = y0 - ((y0 - y1) * (t - lo)) / (hi - lo);
    axis.append(
      s('line', { class: `g-axis-r-tick ${cls}`, x1, x2: x1 + 3, y1: y, y2: y }),
      s('text', { class: `g-tick ${cls}`, x: x1 + 5, y, 'text-anchor': 'start', 'dominant-baseline': 'central' }, fmtTick(t)),
    );
  }
  axis.append(s('text', { class: `g-unit ${cls}`, x: x1 + 5, y: y1 - 8, 'text-anchor': 'start' }, a.unitLabel));
  svg.append(axis);
}
