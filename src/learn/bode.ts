// 周波数特性の図の、描く前の計算(T324。純粋)。複素数・応答・点・範囲・目盛り。
import { evalExpr, parseExpr } from './expr';
import { ticksBetween } from './plot';
import type { Tick } from './plot';
import type { BodeFigure } from './types';

export interface Complex {
  re: number;
  im: number;
}

export const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const mul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
export const div = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
const magnitude = (a: Complex): number => Math.hypot(a.re, a.im);
const angleDeg = (a: Complex): number => (Math.atan2(a.im, a.re) * 180) / Math.PI;

/** 降べきの係数の多項式の s での値 */
export const polynomial = (coefs: readonly number[], s: Complex): Complex => coefs.reduce<Complex>((acc, c) => add(mul(acc, s), { re: c, im: 0 }), { re: 0, im: 0 });

/** H(j2πf) の大きさと位相。係数は降べき、位相は −180〜180 */
export function bodeResponse(num: number[], den: number[], f: number): { ratio: number; db: number; phaseDeg: number } {
  const s: Complex = { re: 0, im: 2 * Math.PI * f };
  const h = div(polynomial(num, s), polynomial(den, s));
  const ratio = magnitude(h);
  return { ratio, db: 20 * Math.log10(ratio), phaseDeg: angleDeg(h) };
}

/** 係数の値。文字列は params の式(検証を通ったもの) */
export function coefValue(c: number | string, params: Record<string, number> = {}): number {
  return typeof c === 'number' ? c : evalExpr(parseExpr(c), { ...params });
}

export interface FreqTick {
  value: number; // [Hz]
  label: string; // 札を書かない線は ''
  major: boolean; // 10 のべき
}

export interface BodeData {
  fs: number[]; // BODE_POINTS 個(対数で等間隔)
  curves: { gain: number[]; phase: number[] }[]; // gain は fig.gain の単位。phase はつないだ角度
  gainRange: [number, number];
  phaseRange: [number, number];
  fTicks: FreqTick[];
  gainTicks: Tick[];
  phaseTicks: Tick[];
}

export const BODE_POINTS = 241;
const DB_SPAN = 80; // 上からこれより下は描かない
const DB_MAX_TICKS = 8;

export function bodeFreqs(fMin: number, fMax: number): number[] {
  const last = BODE_POINTS - 1;
  return Array.from({ length: BODE_POINTS }, (_, i) => (i === 0 ? fMin : i === last ? fMax : fMin * (fMax / fMin) ** (i / last)));
}

/** 隣の点との差が 180° を超えないように、360° を足し引きしてつなぐ */
function unwrap(phases: readonly number[]): number[] {
  let prev: number | null = null;
  return phases.map((p) => {
    if (!Number.isFinite(p)) return p;
    const out = prev === null ? p : p - 360 * Math.round((p - prev) / 360);
    prev = out;
    return out;
  });
}

function extent(lists: readonly number[][]): [number, number] | null {
  let min = Infinity;
  let max = -Infinity;
  for (const list of lists) {
    for (const v of list) {
      if (!Number.isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  return min <= max ? [min, max] : null;
}

/** 値の範囲を step の区切りに広げる。幅が 0 なら上下に 1 区切り */
function snap([min, max]: [number, number], step: number): [number, number] {
  const lo = Math.floor(min / step + 1e-9) * step + 0;
  const hi = Math.ceil(max / step - 1e-9) * step + 0;
  return lo < hi ? [lo, hi] : [lo - step, hi + step];
}

function dbRange(curves: readonly number[][]): [number, number] {
  const found = extent(curves);
  if (!found) return [-DB_SPAN, 0];
  const [lo, hi] = snap(found, 10);
  return [Math.max(lo, hi - DB_SPAN), hi];
}

/** 0 から、最大を 1・2・5 の区切りに切り上げた値まで */
function ratioRange(curves: readonly number[][]): [number, number] {
  const max = extent(curves)?.[1] ?? 0;
  if (!(max > 0)) return [0, 1];
  const pow = 10 ** Math.floor(Math.log10(max));
  const f = [1, 2, 5].find((k) => max <= k * pow * (1 + 1e-9)) ?? 10;
  return [0, Number((f * pow).toPrecision(10))];
}

const signed = (v: number): string => String(v).replace('-', '−');

/** step の倍数の目盛り */
function steppedTicks([lo, hi]: [number, number], step: number, unit: string): Tick[] {
  const out: Tick[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= Math.floor(hi / step + 1e-9); k++) {
    const value = k * step + 0;
    out.push({ value, label: `${signed(value)}${unit}` });
  }
  return out;
}

export function freqLabel(f: number): string {
  const [div, unit] = f >= 1e6 ? [1e6, 'M'] : f >= 1e3 ? [1e3, 'k'] : [1, ''];
  return `${Number((f / div).toPrecision(10))}${unit}`;
}

/** 10 のべきに札、2〜9 倍は線だけ。範囲が狭く 10 のべきの札が 2 本に満たないときは全部に札(描く側で重なりを間引く)。fMax が fMin の 2 倍未満なら等間隔の目盛り */
function freqTicks(fMin: number, fMax: number): FreqTick[] {
  // 2 倍に満たない狭い範囲(拡大図)は、10 のべきの目盛りがないので、等間隔の目盛りに札を付ける
  if (fMax / fMin < 2) return ticksBetween(fMin, fMax).map((t) => ({ value: t.value, label: freqLabel(t.value), major: true }));
  const out: FreqTick[] = [];
  for (let n = Math.floor(Math.log10(fMin)) - 1; n <= Math.floor(Math.log10(fMax)) + 1; n++) {
    for (let k = 1; k <= 9; k++) {
      const value = Number((k * 10 ** n).toPrecision(10));
      if (value < fMin * (1 - 1e-9) || value > fMax * (1 + 1e-9)) continue;
      out.push({ value, label: freqLabel(value), major: k === 1 });
    }
  }
  return out.filter((t) => t.major).length < 2 ? out : out.map((t) => (t.major ? t : { ...t, label: '' }));
}

/** 検証を通った図を受け取る */
export function bodeData(fig: BodeFigure): BodeData {
  const db = (fig.gain ?? 'db') === 'db';
  const fs = bodeFreqs(fig.fMin, fig.fMax);
  const curves = fig.curves.map((c) => {
    const num = c.num.map((v) => coefValue(v, fig.params));
    const den = c.den.map((v) => coefValue(v, fig.params));
    const res = fs.map((f) => bodeResponse(num, den, f));
    return { gain: res.map((r) => (db ? r.db : r.ratio)), phase: unwrap(res.map((r) => r.phaseDeg)) };
  });
  const gains = curves.map((c) => c.gain);
  const gainRange = db ? dbRange(gains) : ratioRange(gains);
  const dbStep = (gainRange[1] - gainRange[0]) / 10 + 1 <= DB_MAX_TICKS ? 10 : 20;
  const found = extent(curves.map((c) => c.phase)) ?? [0, 0];
  const fine = snap(found, 45);
  const phaseStep = fine[1] - fine[0] > 180 ? 90 : 45;
  const phaseRange = phaseStep === 45 ? fine : snap(found, 90);
  return {
    fs,
    curves,
    gainRange,
    phaseRange,
    fTicks: freqTicks(fig.fMin, fig.fMax),
    gainTicks: db ? steppedTicks(gainRange, dbStep, ' dB') : ticksBetween(gainRange[0], gainRange[1]),
    phaseTicks: steppedTicks(phaseRange, phaseStep, '°'),
  };
}
