// 関数のグラフの、描く前の計算(T321。純粋)。点・範囲・目盛り。
import { evalExpr, parseExpr } from './expr';
import type { Expr } from './expr';
import type { PlotFigure } from './types';

export interface Tick {
  value: number; // 軸の値
  label: string;
}

export interface PlotData {
  xs: number[]; // PLOT_POINTS 個
  curves: (number | null)[][]; // 曲線ごと。null は線を切る点
  yRange: [number, number];
  xTicks: Tick[];
  yTicks: Tick[];
}

export const PLOT_POINTS = 401;
const PLOT_LIMIT = 1e6; // これより大きい絶対値は線を切る
const MAX_TICKS = 8;
const HALF_PI = Math.PI / 2;

const round = (v: number): number => Number(v.toPrecision(10)) + 0;

export function plotXs(from: number, to: number): number[] {
  const last = PLOT_POINTS - 1;
  return Array.from({ length: PLOT_POINTS }, (_, i) => (i === last ? to : from + ((to - from) * i) / last));
}

export function plotSamples(expr: Expr, xs: readonly number[], params: Record<string, number> = {}): (number | null)[] {
  const env: Record<string, number> = { ...params };
  return xs.map((x) => {
    env.x = x;
    const y = evalExpr(expr, env);
    return Math.abs(y) <= PLOT_LIMIT ? y : null; // NaN も false になる
  });
}

/** 1・2・5 × 10ⁿ の間隔のうち、本数が 8 以下になるいちばん細かいもの(4〜8 本になる) */
function tickStep(span: number, count: (step: number) => number): number {
  let pow = 10 ** (Math.floor(Math.log10(span)) - 2);
  for (;;) {
    for (const f of [1, 2, 5]) if (count(f * pow) <= MAX_TICKS) return f * pow;
    pow *= 10;
  }
}

export function ticksBetween(lo: number, hi: number, step?: number): Tick[] {
  const first = (s: number): number => Math.ceil(lo / s - 1e-9);
  const last = (s: number): number => Math.floor(hi / s + 1e-9);
  const s = step ?? tickStep(hi - lo, (c) => last(c) - first(c) + 1);
  const out: Tick[] = [];
  for (let k = first(s); k <= last(s); k++) {
    const value = round(k * s);
    out.push({ value, label: String(value) });
  }
  return out;
}

/** π/2 の k 倍の札 */
export function piLabel(k: number): string {
  if (k === 0) return '0';
  const sign = k < 0 ? '−' : '';
  const a = Math.abs(k);
  if (a % 2 === 1) return `${sign}${a === 1 ? '' : a}π/2`;
  return `${sign}${a === 2 ? '' : a / 2}π`;
}

function piTicks(from: number, to: number): Tick[] {
  const out: Tick[] = [];
  // 端を 6.2832 のように丸めて書くので、少しのはみ出しは端の目盛りにする
  for (let k = Math.ceil(from / HALF_PI - 1e-3); k <= Math.floor(to / HALF_PI + 1e-3); k++) {
    out.push({ value: Math.min(to, Math.max(from, k * HALF_PI)), label: piLabel(k) });
  }
  return out;
}

/** 曲線の値に 0 を含めて上下に 5% を足し、目盛りの区切りに広げる(応答の図も使う) */
export function autoRange(curves: (number | null)[][]): [number, number] {
  let min = 0;
  let max = 0;
  for (const c of curves) {
    for (const v of c) {
      if (v === null) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (min === max) return [-1, 1];
  const pad = (max - min) * 0.05;
  const lo = min - pad;
  const hi = max + pad;
  const first = (s: number): number => Math.floor(lo / s + 1e-9);
  const last = (s: number): number => Math.ceil(hi / s - 1e-9);
  const s = tickStep(hi - lo, (c) => last(c) - first(c) + 1);
  return [round(first(s) * s), round(last(s) * s)];
}

/** 検証を通った図を受け取る */
export function plotData(fig: PlotFigure): PlotData {
  const xs = plotXs(fig.x.from, fig.x.to);
  const curves = fig.curves.map((c) => plotSamples(parseExpr(c.y), xs, fig.params));
  const yRange: [number, number] = fig.y ? [fig.y.from, fig.y.to] : autoRange(curves);
  return {
    xs,
    curves,
    yRange,
    xTicks: fig.x.pi ? piTicks(fig.x.from, fig.x.to) : ticksBetween(fig.x.from, fig.x.to, fig.x.step),
    yTicks: ticksBetween(yRange[0], yRange[1], fig.y?.step),
  };
}
