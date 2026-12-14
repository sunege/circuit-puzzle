// フェーザ図の配置(T323)。DOM を使わない。
import type { PhasorArrow, PhasorFigure } from './types';

/** viewBox の 1 辺。縦横の縮尺は同じ */
export const PHASOR_SIZE = 280;
export const PHASOR_FONT = 14;
/** 軸の名前は少し小さく(単位円の線にかからない幅) */
export const PHASOR_AXIS_FONT = 13;
/** 下付き文字の大きさ(字に対する割合) */
export const SUB_SCALE = 0.75;

const PAD = 28; // 札のための余白
const EDGE = 2; // 札と図の端の間
const AXIS_END = 6; // 軸の端と図の端の間
const TIP_GAP = 10; // 矢印の先から札まで
const SIDE_GAP = 12; // 継ぎ足した矢印の真ん中から札まで
const ARC_RATIO = 0.3;
const ARC_MIN = 18;
/** 札の点の高さ(ベースラインから、字の大きさに対する割合)。大文字の頭から少し離す(ゲート 71) */
const DOT_RISE = 1.0;

export interface Point {
  x: number;
  y: number;
}
export interface PhasorBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface PhasorText {
  x: number;
  y: number; // ベースライン
  anchor: 'start' | 'middle' | 'end';
  text: string;
  box: PhasorBox;
}
export interface PhasorArrowLayout {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label: PhasorText;
  dot: Point | null;
}
export interface PhasorArcLayout {
  d: string;
  label: PhasorText | null;
}
export interface PhasorLayout {
  origin: Point;
  scale: number; // px / 1
  arrows: PhasorArrowLayout[];
  circle: number | null; // 円の半径(px)
  ticks: { axis: 're' | 'im'; x: number; y: number }[];
  arcs: PhasorArcLayout[];
  axisEnds: { re0: number; re1: number; im0: number; im1: number }; // 実軸の左右の x、虚軸の下と上の y
  axisNames: { re: PhasorText; im: PhasorText };
}

/** `_` のあと(終わりまで)を下付きに分ける */
export function splitSubscript(label: string): [string, string] {
  const i = label.indexOf('_');
  return i < 0 ? [label, ''] : [label.slice(0, i), label.slice(i + 1).replace(/_/g, '')];
}

function charWidth(ch: string): number {
  if (ch.charCodeAt(0) > 0x2ff) return 1; // 全角
  return /[A-ZMW]/.test(ch) ? 0.7 : 0.6;
}
function labelWidth(label: string, font: number): number {
  const [base, sub] = splitSubscript(label);
  const em = (s: string): number => [...s].reduce((w, c) => w + charWidth(c), 0);
  return (em(base) + em(sub) * SUB_SCALE) * font;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** 点 (px, py) から向き (ux, uy) の先に置く文字(図の中に収める)。dot は上に点のぶんを空ける */
function placeText(text: string, px: number, py: number, ux: number, uy: number, dot = false, font = PHASOR_FONT): PhasorText {
  const anchor = ux > 0.3 ? 'start' : ux < -0.3 ? 'end' : 'middle';
  const w = labelWidth(text, font);
  const up = font * (dot ? 0.85 : 0.5);
  const down = font * 0.5;
  const offset = anchor === 'start' ? 0 : anchor === 'end' ? w : w / 2;
  const left = clamp(px - offset, EDGE, PHASOR_SIZE - EDGE - w);
  const cy = clamp(py + (uy * (up + down)) / 2, EDGE + up, PHASOR_SIZE - EDGE - down);
  return { x: left + offset, y: cy + font * 0.35, anchor, text, box: { x0: left, y0: cy - up, x1: left + w, y1: cy + down } };
}

/** 矢印の始点と先(座標の値) */
function ends(arrows: readonly PhasorArrow[]): { x0: number; y0: number; x1: number; y1: number }[] {
  const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (const a of arrows) {
    const from = a.from !== undefined ? out[a.from]! : null;
    const x0 = from?.x1 ?? 0;
    const y0 = from?.y1 ?? 0;
    out.push({ x0, y0, x1: x0 + a.re, y1: y0 + a.im });
  }
  return out;
}

const overlaps = (a: PhasorBox, b: PhasorBox): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function crosses(box: PhasorBox, line: { x0: number; y0: number; x1: number; y1: number }): boolean {
  const n = Math.ceil(Math.hypot(line.x1 - line.x0, line.y1 - line.y0) / 3) + 1;
  for (let k = 0; k <= n; k++) {
    const x = line.x0 + ((line.x1 - line.x0) * k) / n;
    const y = line.y0 + ((line.y1 - line.y0) * k) / n;
    if (x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1) return true;
  }
  return false;
}

/** 弧。角は to − from を −180°〜180° に収めた値で、正は反時計回り(SVG の y は下向き) */
function arcLayout(fig: PhasorFigure, arc: NonNullable<PhasorFigure['arcs']>[number], arrows: readonly PhasorArrowLayout[], scale: number): PhasorArcLayout {
  const to = fig.arrows[arc.to]!;
  const from = arc.from === 're' ? null : fig.arrows[arc.from]!;
  const a0 = from ? Math.atan2(from.im, from.re) : 0;
  let delta = Math.atan2(to.im, to.re) - a0;
  if (delta > Math.PI) delta -= 2 * Math.PI;
  if (delta <= -Math.PI + 1e-9) delta += 2 * Math.PI;
  const len = Math.min(Math.hypot(to.re, to.im), from ? Math.hypot(from.re, from.im) : Infinity) * scale;
  const r = Math.max(ARC_MIN, len * ARC_RATIO);
  const c = { x: arrows[arc.to]!.x0, y: arrows[arc.to]!.y0 };
  const at = (a: number, radius: number): Point => ({ x: c.x + radius * Math.cos(a), y: c.y - radius * Math.sin(a) });
  const n = (v: number): number => Math.round(v * 10) / 10;
  const p0 = at(a0, r);
  const p1 = at(a0 + delta, r);
  const d = `M ${n(p0.x)} ${n(p0.y)} A ${n(r)} ${n(r)} 0 0 ${delta > 0 ? 0 : 1} ${n(p1.x)} ${n(p1.y)}`;
  const mid = a0 + delta / 2;
  const p = at(mid, r + 4);
  return { d, label: arc.text !== undefined ? placeText(arc.text, p.x, p.y, Math.cos(mid), -Math.sin(mid)) : null };
}

export function phasorLayout(fig: PhasorFigure): PhasorLayout {
  const units = ends(fig.arrows);
  const circle = fig.circle ?? 0;
  const xs = [0, -circle, circle, ...units.flatMap((u) => [u.x0, u.x1])];
  const ys = [0, -circle, circle, ...units.flatMap((u) => [u.y0, u.y1])];
  const [xmin, xmax, ymin, ymax] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const inner = PHASOR_SIZE - 2 * PAD;
  const scale = Math.min(inner / (xmax - xmin), inner / (ymax - ymin));
  // 使わない余りは左右・上下に分ける
  const origin = {
    x: PAD + (inner - (xmax - xmin) * scale) / 2 - xmin * scale,
    y: PAD + (inner - (ymax - ymin) * scale) / 2 + ymax * scale,
  };
  const px = (x: number): number => origin.x + x * scale;
  const py = (y: number): number => origin.y - y * scale;

  const arrows: PhasorArrowLayout[] = units.map((u, i) => {
    const a = fig.arrows[i]!;
    const [x0, y0, x1, y1] = [px(u.x0), py(u.y0), px(u.x1), py(u.y1)];
    const len = Math.hypot(a.re, a.im);
    const ux = a.re / len;
    const uy = -a.im / len; // SVG の向き
    // 原点から: 先のさらに先。継ぎ足し: 真ん中の、矢印の向きの左 90°
    const label =
      a.from === undefined
        ? placeText(a.label, x1 + ux * TIP_GAP, y1 + uy * TIP_GAP, ux, uy, a.dot)
        : placeText(a.label, (x0 + x1) / 2 + uy * SIDE_GAP, (y0 + y1) / 2 - ux * SIDE_GAP, uy, -ux, a.dot);
    const [base] = splitSubscript(a.label);
    const first = [...base][0] ?? '';
    const dot = a.dot ? { x: label.box.x0 + (charWidth(first) * PHASOR_FONT) / 2, y: label.y - PHASOR_FONT * DOT_RISE } : null;
    return { x0, y0, x1, y1, label, dot };
  });

  const arcs = (fig.arcs ?? []).map((arc) => arcLayout(fig, arc, arrows, scale));

  const ticks: PhasorLayout['ticks'] = [];
  const step = fig.ticks;
  if (step !== undefined) {
    const max = Math.max(...xs.map(Math.abs), ...ys.map(Math.abs));
    for (let k = 1; k * step <= max * (1 + 1e-9); k++) {
      for (const v of [k * step, -k * step]) {
        if (px(v) >= AXIS_END && px(v) <= PHASOR_SIZE - AXIS_END - 8) ticks.push({ axis: 're', x: px(v), y: origin.y });
        if (py(v) >= AXIS_END + 8 && py(v) <= PHASOR_SIZE - AXIS_END) ticks.push({ axis: 'im', x: origin.x, y: py(v) });
      }
    }
  }

  // 軸の名前は、矢印やその札に重ならない側に置く
  const taken = [...arrows.map((a) => a.label.box), ...arcs.flatMap((a) => (a.label ? [a.label.box] : []))];
  const free = (t: PhasorText): boolean => !taken.some((b) => overlaps(t.box, b)) && !arrows.some((a) => crosses(t.box, a));
  const pick = (candidates: PhasorText[]): PhasorText => candidates.find(free) ?? candidates[0]!;
  const reName = fig.axes?.re ?? '実軸';
  const imName = fig.axes?.im ?? '虚軸';
  const half = PHASOR_AXIS_FONT * 0.5;
  const axisName = (text: string, x: number, y: number, ux: number): PhasorText => placeText(text, x, y, ux, 0, false, PHASOR_AXIS_FONT);
  const axisNames = {
    re: pick([-1, 1].map((side) => axisName(reName, PHASOR_SIZE - EDGE, origin.y + side * (half + 6), 1))),
    im: pick([axisName(imName, origin.x + 8, AXIS_END + half, 1), axisName(imName, origin.x - 8, AXIS_END + half, -1)]),
  };

  return {
    origin,
    scale,
    arrows,
    circle: fig.circle !== undefined ? fig.circle * scale : null,
    ticks,
    arcs,
    axisEnds: { re0: AXIS_END, re1: PHASOR_SIZE - AXIS_END, im0: PHASOR_SIZE - AXIS_END, im1: AXIS_END },
    axisNames,
  };
}

const signed = (v: number): string => (v < 0 ? `−${-v}` : String(v));

/** 読み上げの文。大きさは 3 桁、角は整数の度 */
export function phasorLabel(fig: PhasorFigure): string {
  const parts = fig.arrows.map((a) => {
    const size = Number(Math.hypot(a.re, a.im).toPrecision(3));
    const deg = Math.round((Math.atan2(a.im, a.re) * 180) / Math.PI);
    return `${a.label}(大きさ ${size}、角 ${signed(deg)}°)`;
  });
  return `フェーザ図: ${parts.join('、')}`;
}
