// 波形の図の、印の文字の置き場所と目盛り(T151。純粋)。
import { niceTicks } from './graphAxis';
import { fmtTick } from './graphGrid';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 図の寸法(viewBox)。スマホ幅(カード幅 約 325 px)でほぼ等倍になる。 */
export const WAVE_W = 320;
export const WAVE_H = 192;
export const WAVE_PLOT: Box = { x0: 48, y0: 24, x1: 308, y1: 158 };
export const WAVE_FONT = 13;
const LINE = 16; // 重なったときに下げる幅

/** 文字の幅の目安(全角は font、半角は 0.6 倍) */
export function textWidth(text: string, font = WAVE_FONT): number {
  let w = 0;
  for (const ch of text) w += ch.charCodeAt(0) > 255 ? font : font * 0.6;
  return w;
}

/** 縦軸の目盛りの文字(「-0.005 V」など)が左に収まるよう、描く枠の左端を右へ寄せる(足りるときは WAVE_PLOT のまま)。 */
export function plotFor(valueLabels: readonly string[], font = WAVE_FONT): Box {
  const widest = Math.max(0, ...valueLabels.map((l) => textWidth(l, font)));
  const x0 = Math.max(WAVE_PLOT.x0, Math.ceil(widest) + 5 + 4); // 目盛りの文字と枠の間 5、図の左端との余白 4
  return { ...WAVE_PLOT, x0 };
}

export interface PlacedMarkText {
  x: number;
  y: number; // ベースライン
  anchor: 'start' | 'middle' | 'end';
  box: Box;
}

export interface MarkInput {
  t?: number;
  v?: number;
  text: string;
}

/** 範囲 [lo, hi] の値を box の中の座標へ(縦は上が hi) */
export interface Mapper {
  px(t: number): number;
  py(v: number): number;
}

function boxOf(x: number, y: number, anchor: PlacedMarkText['anchor'], w: number, font: number): Box {
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
  return { x0, y0: y - font * 0.9, x1: x0 + w, y1: y + font * 0.15 }; // 字の高さ(全角でも上 0.88・下 0.12 ほど)
}

/** 折れ線(点の列)が箱に触れるか。点どうしの間(急に立ち上がる縁など)も 2 px ごとに調べる。 */
function segmentsHit(pts: ReadonlyArray<{ x: number; y: number }>, b: Box): boolean {
  const inBox = (x: number, y: number): boolean => x >= b.x0 - 1 && x <= b.x1 + 1 && y >= b.y0 - 1 && y <= b.y1 + 1;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (inBox(p.x, p.y)) return true;
    const q = pts[i + 1];
    if (!q) break;
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2);
    for (let k = 1; k < n; k++) if (inBox(p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n)) return true;
  }
  return false;
}

const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * 印の文字の置き場所。端に近ければ反対側へ寄せ、先に置いた文字と重なったら 1 行ずつ下げる。
 * t だけ: 縦線の右上(図の上の余白)/ v だけ: 右端の線の上 / 両方: 点の右上。
 */
export function placeMarkTexts(
  marks: readonly MarkInput[],
  m: Mapper,
  plot: Box = WAVE_PLOT,
  width = WAVE_W,
  font = WAVE_FONT,
  avoid: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = [],
  taken: ReadonlyArray<Box> = [], // 先に置いてある文字(軸の名前など)
): PlacedMarkText[] {
  const placed: PlacedMarkText[] = [];
  for (const mk of marks) {
    const w = textWidth(mk.text, font);
    let x: number;
    let y: number;
    let anchor: PlacedMarkText['anchor'] = 'start';
    if (mk.t !== undefined && mk.v === undefined) {
      x = m.px(mk.t) + 4;
      y = plot.y0 - 7;
      if (x + w > width - 2) {
        anchor = 'end';
        x = m.px(mk.t) - 4;
      }
    } else if (mk.t === undefined && mk.v !== undefined) {
      anchor = 'end';
      x = plot.x1 - 3;
      y = m.py(mk.v) - 5;
      // 線(avoid)に重なるなら、上・下へ 6 px ずつ(最大 18 px。遠くへ逃げると別の線の札に見える)離して、図に収まり線に触れない最初の高さを探す(T164)
      const hits = (yy: number): boolean => {
        const b = boxOf(x, yy, anchor, w, font);
        return avoid.some((pts) => segmentsHit(pts, b));
      };
      if (hits(y)) {
        const base = y;
        let found = false;
        for (let k = 1; k <= 3 && !found; k++) {
          // 下は軸の際(横軸の線の少し下)まで許す。下の端の近くの線の札が、遠い上へ逃げて別の線の札に見えないように(T166)
          for (const yy of [base - 6 * k, base + font + 5 + 6 * (k - 1)]) {
            const b = boxOf(x, yy, anchor, w, font);
            if (b.y0 >= plot.y0 - 12 && b.y1 <= plot.y1 + 8 && !hits(yy)) {
              y = yy;
              found = true;
              break;
            }
          }
        }
      }
    } else {
      const px = m.px(mk.t ?? 0);
      const py = m.py(mk.v ?? 0);
      // 点の右上 → 右下 → 左上 → 左下の順に、図に収まり、線に触れない最初の置き場所
      const cands: Array<{ x: number; y: number; a: PlacedMarkText['anchor'] }> = [
        { x: px + 9, y: py - 9, a: 'start' },
        { x: px + 9, y: py + 9 + font, a: 'start' },
        { x: px - 9, y: py - 9, a: 'end' },
        { x: px - 9, y: py + 9 + font, a: 'end' },
      ];
      const fits = (c: (typeof cands)[number]): boolean => {
        const b = boxOf(c.x, c.y, c.a, w, font);
        return b.x0 >= 2 && b.x1 <= width - 2 && b.y0 >= plot.y0 - 12 && b.y1 <= plot.y1;
      };
      const free = (c: (typeof cands)[number]): boolean => {
        const b = boxOf(c.x, c.y, c.a, w, font);
        return !avoid.some((pts) => pts.some((p) => p.x >= b.x0 - 1 && p.x <= b.x1 + 1 && p.y >= b.y0 - 1 && p.y <= b.y1 + 1));
      };
      const pick = cands.find((c) => fits(c) && free(c)) ?? cands.find(fits) ?? cands[0]!;
      x = pick.x;
      y = pick.y;
      anchor = pick.a;
    }
    let box = boxOf(x, y, anchor, w, font);
    for (let guard = 0; guard < 6 && (taken.some((b) => overlaps(b, box)) || placed.some((p) => overlaps(p.box, box))); guard++) {
      y += LINE;
      box = boxOf(x, y, anchor, w, font);
    }
    placed.push({ x, y, anchor, box });
  }
  return placed;
}

/** 接線の見える部分: 点 (t, v) を通る傾き slope の直線を、時刻 t0〜t1・値 lo〜hi の枠で切る(T316)。枠に入らなければ null */
export function clipTangent(
  t: number,
  v: number,
  slope: number,
  frame: { t0: number; t1: number; lo: number; hi: number },
): [{ t: number; v: number }, { t: number; v: number }] | null {
  let a = frame.t0;
  let b = frame.t1;
  if (slope === 0) {
    if (v < frame.lo || v > frame.hi) return null;
  } else {
    const atLo = t + (frame.lo - v) / slope;
    const atHi = t + (frame.hi - v) / slope;
    a = Math.max(a, Math.min(atLo, atHi));
    b = Math.min(b, Math.max(atLo, atHi));
  }
  if (!(a < b)) return null;
  const on = (tt: number): { t: number; v: number } => ({ t: tt, v: Math.min(frame.hi, Math.max(frame.lo, v + slope * (tt - t))) });
  return [on(a), on(b)];
}

/** 塗りの札を置く横の位置(塗りの幅に対する割合)。真ん中から順に試す */
const AREA_SPOTS = [0.5, 0.35, 0.65, 0.2, 0.8];

/**
 * 塗りの札の置き場所(T316)。top は塗りの上の線の点(左から右)、baseY は 0 の横線。
 * 塗りの中に字が収まる所 → なければ塗りの真ん中の上。先に置いた札(others)と重ならないようにする。
 */
export function placeAreaText(
  text: string,
  top: ReadonlyArray<{ x: number; y: number }>,
  baseY: number,
  plot: Box = WAVE_PLOT,
  others: ReadonlyArray<Box> = [],
  avoid: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = [],
  font = WAVE_FONT,
): PlacedMarkText {
  const w = textWidth(text, font);
  const left = top[0]!.x;
  const right = top[top.length - 1]!.x;
  const clampX = (x: number): number => Math.min(plot.x1 - w / 2, Math.max(plot.x0 + w / 2, x));
  /** 箱の横の範囲にかかる上の線の y(端の分は、すぐ外の点まで含める) */
  const ysUnder = (x: number): number[] =>
    top.filter((p, i) => (top[i + 1]?.x ?? p.x) >= x - w / 2 && (top[i - 1]?.x ?? p.x) <= x + w / 2).map((p) => p.y);
  const free = (b: Box): boolean => !others.some((o) => overlaps(o, b)) && !avoid.some((pts) => segmentsHit(pts, b));
  if (w + 4 <= right - left) {
    for (const spot of AREA_SPOTS) {
      const x = Math.min(right - w / 2 - 2, Math.max(left + w / 2 + 2, left + (right - left) * spot));
      const ys = ysUnder(x);
      const from = Math.max(...ys.map((y) => Math.min(y, baseY)));
      const to = Math.min(...ys.map((y) => Math.max(y, baseY)));
      if (to - from < font * 1.05 + 6) continue;
      const y = (from + to) / 2 + font * 0.38;
      const box = boxOf(x, y, 'middle', w, font);
      if (free(box)) return { x, y, anchor: 'middle', box };
    }
  }
  const x = clampX((left + right) / 2);
  let y = Math.max(plot.y0 + font * 0.9, Math.min(baseY, ...ysUnder(x)) - 6);
  let box = boxOf(x, y, 'middle', w, font);
  for (let guard = 0; guard < 6 && others.some((o) => overlaps(o, box)); guard++) {
    y += LINE;
    box = boxOf(x, y, 'middle', w, font);
  }
  return { x, y, anchor: 'middle', box };
}

export interface Tick {
  value: number; // 軸の値(縦は表示の単位: V か mA)
  label: string;
}

/** 横軸の目盛り(秒)。startS〜durationS(端を含む)。上限 6 本で、数字が隣と接するときは減らす(上限 2 本まで)。 */
export function timeTicks(startS: number, durationS: number, plot: Box = WAVE_PLOT): Tick[] {
  for (let max = 6; ; max--) {
    const ticks = niceTicks(startS, durationS, max).map((value) => ({ value, label: fmtTick(value) }));
    if (max <= 2 || ticks.length < 2) return ticks;
    const gap = ((plot.x1 - plot.x0) * (ticks[1]!.value - ticks[0]!.value)) / (durationS - startS);
    if (gap >= Math.max(...ticks.map((t) => textWidth(t.label))) + 6) return ticks;
  }
}

/** 縦軸の目盛り。lo・hi は内部の値(V か A)。電流は mA で出す。value は内部の値。 */
export function valueTicks(lo: number, hi: number, kind: 'voltage' | 'current'): Tick[] {
  const k = kind === 'current' ? 1000 : 1;
  const unit = kind === 'current' ? 'mA' : 'V';
  const vals = niceTicks(lo * k, hi * k, 5);
  const labels = tickLabels(vals);
  return vals.map((v, i) => ({ value: v / k, label: v === 0 ? '0' : `${labels[i]} ${unit}` }));
}

/** 目盛りの数字。有効数字 3 桁(fmtTick)で隣と同じになるとき(拡大図の 11.32・11.34 V など)は、違いが出る桁まで増やす。 */
function tickLabels(vals: readonly number[]): string[] {
  const plain = vals.map(fmtTick);
  if (new Set(plain).size === plain.length) return plain;
  for (let digits = 1; digits <= 8; digits++) {
    const fixed = vals.map((v) => v.toFixed(digits));
    if (new Set(fixed).size === fixed.length) return fixed;
  }
  return plain;
}

/** 印の値の文字(図の外に出さない確認用)。 */
export function inside(b: Box, width = WAVE_W, height = WAVE_H): boolean {
  return b.x0 >= 0 && b.x1 <= width && b.y0 >= 0 && b.y1 <= height;
}
