// 極・零点の図の配置と読み上げ(T329)。DOM を使わない。根の計算は roots.ts。
import { coefValue } from './bode';
import { ticksBetween } from './plot';
import { polyRoots, rootMarks } from './roots';
import type { Root, RootMark } from './roots';
import type { PolesFigure } from './types';

export { polyRoots, rootMarks } from './roots';

/** viewBox の 1 辺 */
export const POLES_SIZE = 280;
export const POLES_FONT = 13;
/** × と ○ の半分の大きさ */
export const POLES_MARK = 5;
/** 枠は正方形(縦横の縮尺が違うときも同じ大きさ) */
const PLOT: PolesBox = { x0: 44, y0: 22, x1: 266, y1: 244 };

export interface PolesBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface PolesText {
  x: number;
  y: number; // ベースライン
  anchor: 'start' | 'middle' | 'end';
  text: string;
  box: PolesBox;
}
export interface PolesMark {
  system: number;
  kind: 'pole' | 'zero';
  x: number; // 範囲の外の根は枠の端
  y: number;
  count: number;
  out: { x: number; y: number } | null; // 範囲の外の向き(長さ 1)
  countText: PolesText | null;
}
export interface PolesTick {
  value: number;
  pos: number; // x か y
  label: string; // 札を書かない線は ''
}
export interface PolesLayout {
  plot: PolesBox;
  re: [number, number];
  im: [number, number];
  xTicks: PolesTick[];
  yTicks: PolesTick[];
  axisX: number | null; // jω 軸の x(範囲の外なら null)
  axisY: number | null; // σ 軸の y
  stable: number | null; // 「安定」の色を敷く右端の x
  stableText: PolesText | null;
  marks: PolesMark[];
  values: (PolesText & { system: number })[];
  circle: { cx: number; cy: number; rx: number; ry: number; label: PolesText | null } | null;
}

interface SystemRoots {
  poles: RootMark[];
  zeros: RootMark[];
}

function systemRoots(fig: PolesFigure): SystemRoots[] {
  const value = (c: number | string): number => coefValue(c, fig.params);
  return fig.systems.map((s) => ({ poles: rootMarks(polyRoots(s.den.map(value))), zeros: rootMarks(polyRoots(s.num.map(value))) }));
}

/** 有効数字 3 けた。1000 以上は k・M */
function numberText(v: number): string {
  const r = Number(v.toPrecision(3));
  const [div, unit] = Math.abs(r) >= 1e6 ? [1e6, 'M'] : Math.abs(r) >= 1e3 ? [1e3, 'k'] : [1, ''];
  return `${Number((r / div).toPrecision(3))}${unit}`.replace('-', '−');
}

/** 根の札。虚部のある根は共役の組をまとめて書く */
export function rootText(r: Root): string {
  if (r.im === 0) return numberText(r.re);
  const im = `±j${numberText(Math.abs(r.im))}`;
  return r.re === 0 ? im : `${numberText(r.re)} ± j${numberText(Math.abs(r.im))}`;
}

/** 読み上げの文 */
export function polesLabel(fig: PolesFigure): string {
  const list = (marks: readonly RootMark[]): string =>
    marks
      .filter((m) => m.im >= 0)
      .map((m) => `${rootText(m)}${m.count > 1 ? `(${m.count} つ重なり)` : ''}`)
      .join('、');
  const systems = systemRoots(fig).map((r, i) => {
    const label = fig.systems[i]!.label;
    const parts = [`極 ${list(r.poles)}`, ...(r.zeros.length > 0 ? [`零点 ${list(r.zeros)}`] : [])].join('、');
    return label !== undefined ? `${label} ${parts}` : parts;
  });
  return `極と零点: ${systems.join('。')}`;
}

/** 1・2・5 の区切りに切り上げる */
function niceCeil(v: number): number {
  const pow = 10 ** Math.floor(Math.log10(v));
  const f = [1, 2, 5].find((k) => v <= k * pow * (1 + 1e-9)) ?? 10;
  return Number((f * pow).toPrecision(10));
}

function charWidth(ch: string): number {
  if (ch.charCodeAt(0) > 0x2ff && ch !== '−') return 1; // 全角
  return /[A-ZMW]/.test(ch) ? 0.7 : 0.6;
}
const textWidth = (text: string): number => [...text].reduce((w, c) => w + charWidth(c), 0) * POLES_FONT;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** 横は anchor と x、縦は中心 cy の文字。枠の中に収める */
function textAt(text: string, x: number, cy: number, anchor: PolesText['anchor']): PolesText {
  const w = textWidth(text);
  const half = POLES_FONT / 2;
  const offset = anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2;
  const left = clamp(x - offset, PLOT.x0 + 2, PLOT.x1 - 2 - w);
  const mid = clamp(cy, PLOT.y0 + half + 1, PLOT.y1 - half - 1);
  return { x: left + offset, y: mid + POLES_FONT * 0.36, anchor, text, box: { x0: left, y0: mid - half, x1: left + w, y1: mid + half } };
}

const overlapArea = (a: PolesBox, b: PolesBox): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

interface Lines {
  taken: PolesBox[];
  axisX: number | null;
  axisY: number | null;
  circle: { x: number; y: number }[];
}

/** 他の札・印に重ならず、軸と円の線をなるべく避ける候補を選ぶ */
function place(candidates: readonly PolesText[], lines: Lines): PolesText {
  const score = ({ box }: PolesText): number =>
    lines.taken.reduce((s, t) => s + overlapArea(box, t) * 10, 0) +
    (lines.axisX !== null && box.x0 < lines.axisX && lines.axisX < box.x1 ? 20 : 0) +
    (lines.axisY !== null && box.y0 < lines.axisY && lines.axisY < box.y1 ? 10 : 0) +
    (lines.circle.some((p) => p.x > box.x0 && p.x < box.x1 && p.y > box.y0 && p.y < box.y1) ? 10 : 0);
  const scores = candidates.map(score);
  return candidates[scores.indexOf(Math.min(...scores))]!;
}

/** 印のまわりの札の候補。preferLeft なら左側を先に */
function around(text: string, x: number, y: number, preferLeft: boolean): PolesText[] {
  const side = preferLeft ? [-1, 1] : [1, -1];
  const corner = [-11, 11].flatMap((dy) => side.map((d) => textAt(text, x + d * 6, y + dy, d < 0 ? 'end' : 'start')));
  const middle = [-15, 16, -29, 30].map((dy) => textAt(text, x, y + dy, 'middle'));
  return [...corner, ...middle];
}

/** 軸の目盛り。札が隣に重なるときは 1 本おきにする */
function axisTicks([lo, hi]: [number, number], pos: (v: number) => number, fits: (a: PolesTick, b: PolesTick) => boolean): PolesTick[] {
  const ticks = ticksBetween(lo, hi).map((t) => ({ value: t.value, pos: pos(t.value), label: numberText(t.value) }));
  if (ticks.every((t, i) => i === 0 || fits(ticks[i - 1]!, t))) return ticks;
  const zero = Math.max(0, ticks.findIndex((t) => t.value === 0));
  return ticks.map((t, i) => ((i - zero) % 2 === 0 ? t : { ...t, label: '' }));
}

export function polesLayout(fig: PolesFigure): PolesLayout {
  const systems = systemRoots(fig);
  const radius = fig.circle ? coefValue(fig.circle.r, fig.params) : 0;
  const all = systems.flatMap((s) => [...s.poles, ...s.zeros]);
  const max = Math.max(radius, ...all.map((r) => Math.hypot(r.re, r.im)));
  const auto = max > 0 ? niceCeil(max * 1.2) : 1;
  const re: [number, number] = fig.re ? [fig.re.min, fig.re.max] : [-auto, auto];
  const im: [number, number] = fig.im ? [fig.im.min, fig.im.max] : [-auto, auto];
  const sx = (PLOT.x1 - PLOT.x0) / (re[1] - re[0]);
  const sy = (PLOT.y1 - PLOT.y0) / (im[1] - im[0]);
  const px = (v: number): number => PLOT.x0 + (v - re[0]) * sx;
  const py = (v: number): number => PLOT.y1 - (v - im[0]) * sy;

  const axisX = re[0] <= 0 && re[1] >= 0 ? px(0) : null;
  const axisY = im[0] <= 0 && im[1] >= 0 ? py(0) : null;
  const stable = re[0] < 0 ? Math.min(PLOT.x1, px(0)) : null;
  const stableText = stable !== null && stable - PLOT.x0 >= textWidth('安定') + 8 ? textAt('安定', PLOT.x0 + 5, PLOT.y0 + 11, 'start') : null;

  const marks: PolesMark[] = [];
  const labels: { system: number; text: string; x: number; y: number }[] = [];
  systems.forEach((s, system) => {
    // 零点を先に並べる(描くとき、重なった極の × が上になる)
    for (const [kind, list] of [['zero', s.zeros], ['pole', s.poles]] as const) {
      for (const r of list) {
        const [rx, ry] = [px(r.re), py(r.im)];
        const x = clamp(rx, PLOT.x0, PLOT.x1);
        const y = clamp(ry, PLOT.y0, PLOT.y1);
        const dx = Math.abs(rx - x) > 0.01 ? Math.sign(rx - x) : 0;
        const dy = Math.abs(ry - y) > 0.01 ? Math.sign(ry - y) : 0;
        const len = Math.hypot(dx, dy);
        const out = len > 0 ? { x: dx / len, y: dy / len } : null;
        const countText = r.count > 1 ? textAt(String(r.count), x + 5, y - 10, 'start') : null;
        marks.push({ system, kind, x, y, count: r.count, out, countText });
        const text = rootText(r);
        // 共役の組は上の 1 つだけに札。同じ位置の同じ札は 1 回
        const shown = r.im >= 0 && !labels.some((l) => l.text === text && Math.hypot(l.x - x, l.y - y) < 1);
        if (fig.values && shown) labels.push({ system, text, x, y });
      }
    }
  });

  const taken: PolesBox[] = marks.map((m) => ({ x0: m.x - POLES_MARK, y0: m.y - POLES_MARK, x1: m.x + POLES_MARK, y1: m.y + POLES_MARK }));
  for (const m of marks) if (m.countText) taken.push(m.countText.box);
  if (stableText) taken.push(stableText.box);

  let circle: PolesLayout['circle'] = null;
  const ring: { x: number; y: number }[] = [];
  const lines: Lines = { taken, axisX, axisY, circle: ring };
  if (fig.circle) {
    const [cx, cy, rx, ry] = [px(0), py(0), radius * sx, radius * sy];
    let label: PolesText | null = null;
    if (fig.circle.label !== undefined) {
      const text = fig.circle.label;
      const candidates = [45, 60, 30, 120, 135, -45].map((deg) => {
        const t = (deg * Math.PI) / 180;
        const right = Math.cos(t) > 0;
        const x = cx + rx * Math.cos(t) + (right ? 3 : -3);
        return textAt(text, x, cy - ry * Math.sin(t) - Math.sign(Math.sin(t)) * 8, right ? 'start' : 'end');
      });
      label = place(candidates, lines);
      taken.push(label.box);
    }
    for (let k = 0; k < 360; k += 2) ring.push({ x: cx + rx * Math.cos((k * Math.PI) / 180), y: cy - ry * Math.sin((k * Math.PI) / 180) });
    circle = { cx, cy, rx, ry, label };
  }

  const values = labels.map((l) => {
    const t = place(around(l.text, l.x, l.y, axisX !== null && l.x < axisX), lines);
    taken.push(t.box);
    return { ...t, system: l.system };
  });

  return {
    plot: PLOT,
    re,
    im,
    xTicks: axisTicks(re, px, (a, b) => b.pos - a.pos >= (textWidth(a.label) + textWidth(b.label)) / 2 + 4),
    yTicks: axisTicks(im, py, (a, b) => a.pos - b.pos >= POLES_FONT + 2),
    axisX,
    axisY,
    stable,
    stableText,
    marks,
    values,
    circle,
  };
}
