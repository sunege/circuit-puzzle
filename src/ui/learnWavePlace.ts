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
  return { x0, y0: y - font, x1: x0 + w, y1: y + font * 0.3 };
}

const overlaps = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * 印の文字の置き場所。端に近ければ反対側へ寄せ、先に置いた文字と重なったら 1 行ずつ下げる。
 * t だけ: 縦線の右上(図の上の余白)/ v だけ: 右端の線の上 / 両方: 点の右上。
 */
export function placeMarkTexts(marks: readonly MarkInput[], m: Mapper, plot: Box = WAVE_PLOT, width = WAVE_W, font = WAVE_FONT): PlacedMarkText[] {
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
    } else {
      const px = m.px(mk.t ?? 0);
      const py = m.py(mk.v ?? 0);
      x = px + 9;
      y = py - 9;
      if (x + w > width - 2) {
        anchor = 'end';
        x = px - 9;
      }
      if (y - font < plot.y0 - 12) y = py + 9 + font; // 上に入らなければ下へ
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

/** 横軸の目盛り(秒)。4〜6 本。 */
export function timeTicks(durationS: number): Tick[] {
  return niceTicks(0, durationS, 6).map((value) => ({ value, label: fmtTick(value) }));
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
