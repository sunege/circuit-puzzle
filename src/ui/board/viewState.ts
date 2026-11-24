import type { Rect } from './geometry';

/** 表示範囲。(x, y) は表示領域の左上にあたるワールド座標、scale は 1 ワールド単位あたりの画面 px。 */
export interface ViewState {
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 3;

export const clampScale = (s: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

/** bounds 全体が size に収まる表示(中央寄せ)。 */
export function fitView(bounds: Rect, size: Size): ViewState {
  const scale = clampScale(Math.min(size.w / bounds.w, size.h / bounds.h));
  return {
    scale,
    x: bounds.x + bounds.w / 2 - size.w / scale / 2,
    y: bounds.y + bounds.h / 2 - size.h / scale / 2,
  };
}

/** anchor(画面 px)の下のワールド座標を動かさずに、factor 倍に拡大縮小する。 */
export function zoomAt(view: ViewState, factor: number, anchor: { x: number; y: number }): ViewState {
  const scale = clampScale(view.scale * factor);
  const wx = view.x + anchor.x / view.scale;
  const wy = view.y + anchor.y / view.scale;
  return { scale, x: wx - anchor.x / scale, y: wy - anchor.y / scale };
}

/** 画面 px の分だけ内容を動かす(ドラッグした向きに内容がついてくる)。 */
export function panBy(view: ViewState, dxPx: number, dyPx: number): ViewState {
  return { ...view, x: view.x - dxPx / view.scale, y: view.y - dyPx / view.scale };
}

/** 盤面が画面の外へ完全に消えないようにする(表示領域と盤面の重なりを半分以上に保つ)。 */
export function clampView(view: ViewState, bounds: Rect, size: Size): ViewState {
  const vw = size.w / view.scale;
  const vh = size.h / view.scale;
  const keepX = Math.min(vw, bounds.w) / 2;
  const keepY = Math.min(vh, bounds.h) / 2;
  const x = Math.min(bounds.x + bounds.w - keepX, Math.max(bounds.x - vw + keepX, view.x));
  const y = Math.min(bounds.y + bounds.h - keepY, Math.max(bounds.y - vh + keepY, view.y));
  return x === view.x && y === view.y ? view : { ...view, x, y };
}

/** 端から何 px 以内に入ると自動でパンするか、1 フレームに何 px 動かすか。 */
export const AUTO_PAN_EDGE_PX = 32;
export const AUTO_PAN_STEP_PX = 6;

/**
 * ドラッグ中の指(表示領域の左上からの px)が端に近いときの、自動パンの量(画面 px。panBy に渡す向き)。
 * 右の端に近ければ表示が右へ動く = 内容は左へ動くので dx は負。端から離れていれば 0。
 */
export function autoPanDelta(pointer: { x: number; y: number }, size: Size): { dx: number; dy: number } {
  const axis = (p: number, len: number): number => {
    if (p < AUTO_PAN_EDGE_PX) return AUTO_PAN_STEP_PX;
    if (p > len - AUTO_PAN_EDGE_PX) return -AUTO_PAN_STEP_PX;
    return 0;
  };
  return { dx: axis(pointer.x, size.w), dy: axis(pointer.y, size.h) };
}
