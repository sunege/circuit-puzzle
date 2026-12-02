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
    for (let guard = 0; guard < 6 && placed.some((p) => overlaps(p.box, box)); guard++) {
      y += LINE;
      box = boxOf(x, y, anchor, w, font);
    }
    placed.push({ x, y, anchor, box });
  }
  return placed;
}

export interface Tick {
  value: number; // 軸の値(縦は表示の単位: V か mA)
  label: string;
}

/** 横軸の目盛り(秒)。4〜6 本。startS〜durationS(端を含む)。 */
export function timeTicks(startS: number, durationS: number): Tick[] {
  return niceTicks(startS, durationS, 6).map((value) => ({ value, label: fmtTick(value) }));
}

/** 縦軸の目盛り。lo・hi は内部の値(V か A)。電流は mA で出す。value は内部の値。 */
export function valueTicks(lo: number, hi: number, kind: 'voltage' | 'current'): Tick[] {
  const k = kind === 'current' ? 1000 : 1;
  const unit = kind === 'current' ? 'mA' : 'V';
  return niceTicks(lo * k, hi * k, 5).map((v) => ({ value: v / k, label: v === 0 ? '0' : `${fmtTick(v)} ${unit}` }));
}

/** 印の値の文字(図の外に出さない確認用)。 */
export function inside(b: Box, width = WAVE_W, height = WAVE_H): boolean {
  return b.x0 >= 0 && b.x1 <= width && b.y0 >= 0 && b.y1 <= height;
}
