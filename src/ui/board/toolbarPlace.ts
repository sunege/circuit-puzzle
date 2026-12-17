import type { Wire } from '../../board/model';
import { CELL } from './geometry';
import type { Rect } from './geometry';
import type { Size, ViewState } from './viewState';

/** ツールバーと部品の枠の間(px)。 */
export const TOOLBAR_GAP = 8;
/** ツールバーと表示領域の端の間(px)。 */
export const TOOLBAR_PAD = 4;

export interface ToolbarSpot {
  x: number;
  y: number;
  side: 'above' | 'below';
}

/** ワールド座標の長方形を、表示領域(左上が origin の画面 px)の長方形にする。 */
export function worldRectToScreen(r: Rect, view: ViewState, origin: { x: number; y: number } = { x: 0, y: 0 }): Rect {
  return {
    x: origin.x + (r.x - view.x) * view.scale,
    y: origin.y + (r.y - view.y) * view.scale,
    w: r.w * view.scale,
    h: r.h * view.scale,
  };
}

/** 配線のツールバーの基準: 線分の中点(大きさ 0 の長方形、ワールド座標)。 */
export function wireAnchor(wire: Wire): Rect {
  return { x: ((wire.from.x + wire.to.x) / 2) * CELL, y: ((wire.from.y + wire.to.y) / 2) * CELL, w: 0, h: 0 };
}

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * ツールバーの左上の位置(表示領域の画面 px)を決める。
 * - 基準(選んだ部品を回したときに通る範囲。`toolbarHold.turningBox`)の上に中央をそろえて出す。上に入らなければ下。
 * - 左右にはみ出すなら内側へずらす。
 * - 避ける長方形(右下のボタン群・上端のバナー)に重なるなら、横へずらして避ける。それでも避けられなければ次の候補。
 * - どれもだめなら、部品を隠すより避ける長方形に重ねる(上か下に入る側)。それも入らなければ、上に出して表示領域の内側へ押し込む。
 * 盤の文字や OUT の札は見ない。避けると、回す・値を変えるたびにツールバーが動いて続けて押せないため。
 * 基準が表示領域の外なら null(出さない)。
 */
export function placeToolbar(anchor: Rect, size: Size, area: Size, avoid: readonly Rect[] = []): ToolbarSpot | null {
  if (anchor.x + anchor.w < 0 || anchor.x > area.w || anchor.y + anchor.h < 0 || anchor.y > area.h) return null;
  const pad = TOOLBAR_PAD;
  const gap = TOOLBAR_GAP;
  const maxX = Math.max(pad, area.w - pad - size.w);
  const clampX = (x: number): number => Math.min(maxX, Math.max(pad, x));
  const cx = anchor.x + anchor.w / 2;
  const free = (r: Rect): boolean => !avoid.some((a) => overlaps(r, a));

  const candidates: { y: number; side: ToolbarSpot['side'] }[] = [
    { y: anchor.y - gap - size.h, side: 'above' },
    { y: anchor.y + anchor.h + gap, side: 'below' },
  ];
  // 上・下のどちらも避けられないときの、部品の左右(縦は部品の中央にそろえる)
  const midY = anchor.y + anchor.h / 2 - size.h / 2;
  const sides: { x: number; y: number; side: ToolbarSpot['side'] }[] = [
    { x: anchor.x - gap - size.w, y: midY, side: 'above' },
    { x: anchor.x + anchor.w + gap, y: midY, side: 'above' },
  ];
  for (const c of candidates) {
    if (c.y < pad || c.y + size.h > area.h - pad) continue;
    const x = clampX(cx - size.w / 2);
    const rect = { x, y: c.y, w: size.w, h: size.h };
    if (free(rect)) return { x, y: c.y, side: c.side };
    // 重なった長方形の左か右へずらす
    const hits = avoid.filter((a) => overlaps(rect, a));
    const left = Math.min(...hits.map((a) => a.x)) - gap - size.w;
    const right = Math.max(...hits.map((a) => a.x + a.w)) + gap;
    for (const sx of [left, right].sort((a, b) => Math.abs(a - x) - Math.abs(b - x))) {
      if (sx < pad || sx > maxX) continue;
      if (free({ x: sx, y: c.y, w: size.w, h: size.h })) return { x: sx, y: c.y, side: c.side };
    }
  }
  for (const c of sides) {
    const y = Math.min(Math.max(pad, area.h - pad - size.h), Math.max(pad, c.y));
    if (c.x < pad || c.x > maxX) continue;
    if (free({ x: c.x, y, w: size.w, h: size.h })) return { x: c.x, y, side: c.side };
  }
  for (const c of candidates) {
    if (c.y >= pad && c.y + size.h <= area.h - pad) return { x: clampX(cx - size.w / 2), y: c.y, side: c.side };
  }
  const y = Math.min(Math.max(pad, area.h - pad - size.h), Math.max(pad, candidates[0].y));
  return { x: clampX(cx - size.w / 2), y, side: 'above' };
}
