// フェーザ図(`phasor`)の検証(T323)。
import type { PhasorArc, PhasorArrow, PhasorFigure } from './types';
import { arr, fail, num, obj, optTrue, str } from './validate';

/** 半軸の目盛りの本数の上限 */
const MAX_TICKS = 10;

function short(v: unknown, path: string, max: number, ignore = ''): string {
  const s = str(v, path);
  if ([...s].filter((c) => c !== ignore).length > max) fail(path, `は ${max} 文字までです`);
  return s;
}

function positive(v: unknown, path: string): number {
  const n = num(v, path);
  if (!(n > 0)) fail(path, 'は 0 より大きい数でなければなりません');
  return n;
}

function index(v: unknown, path: string, count: number, limit: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= count) return fail(path, `は${limit}の番号でなければなりません`);
  return v;
}

function arrow(v: unknown, path: string, i: number): PhasorArrow {
  const o = obj(v, path);
  const out: PhasorArrow = { re: num(o.re, `${path}.re`), im: num(o.im, `${path}.im`), label: short(o.label, `${path}.label`, 12, '_') };
  if (out.re === 0 && out.im === 0) fail(path, 'の矢印の長さが 0 です');
  if (o.from !== undefined) out.from = index(o.from, `${path}.from`, i, '自分より前の矢印');
  for (const k of ['dot', 'dash', 'proj'] as const) if (optTrue(o[k], `${path}.${k}`)) out[k] = true;
  return out;
}

function arc(v: unknown, path: string, count: number): PhasorArc {
  const o = obj(v, path);
  const from = o.from === 're' ? 're' : index(o.from, `${path}.from`, count, "'re' か矢印");
  const to = index(o.to, `${path}.to`, count, '矢印');
  if (from === to) fail(path, 'の from と to は違う矢印でなければなりません');
  return { from, to, ...(o.text !== undefined ? { text: short(o.text, `${path}.text`, 8) } : {}) };
}

/** 原点・矢印の両端・円の、座標の絶対値の最大 */
function extent(arrows: readonly PhasorArrow[], circle: number): number {
  const ends: { re: number; im: number }[] = [];
  let max = circle;
  for (const a of arrows) {
    const start = a.from !== undefined ? ends[a.from]! : { re: 0, im: 0 };
    const end = { re: start.re + a.re, im: start.im + a.im };
    ends.push(end);
    max = Math.max(max, Math.abs(end.re), Math.abs(end.im));
  }
  return max;
}

export function phasorFigure(o: Record<string, unknown>, path: string): PhasorFigure {
  const list = arr(o.arrows, `${path}.arrows`);
  if (list.length < 1 || list.length > 4) fail(`${path}.arrows`, 'は 1〜4 個でなければなりません');
  const arrows = list.map((a, i) => arrow(a, `${path}.arrows[${i}]`, i));
  const out: PhasorFigure = { kind: 'phasor', arrows };
  if (o.circle !== undefined) out.circle = positive(o.circle, `${path}.circle`);
  if (o.arcs !== undefined) {
    const arcs = arr(o.arcs, `${path}.arcs`);
    if (arcs.length > 2) fail(`${path}.arcs`, 'は 2 個までです');
    out.arcs = arcs.map((a, i) => arc(a, `${path}.arcs[${i}]`, arrows.length));
  }
  if (o.axes !== undefined) {
    const axes = obj(o.axes, `${path}.axes`);
    out.axes = {};
    for (const k of ['re', 'im'] as const) if (axes[k] !== undefined) out.axes[k] = short(axes[k], `${path}.axes.${k}`, 6);
  }
  if (o.ticks !== undefined) {
    out.ticks = positive(o.ticks, `${path}.ticks`);
    if (extent(arrows, out.circle ?? 0) / out.ticks > MAX_TICKS + 1e-9) fail(`${path}.ticks`, `は目盛りが半軸に ${MAX_TICKS} 本以下になる値でなければなりません`);
  }
  return out;
}
