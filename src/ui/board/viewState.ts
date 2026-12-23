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

/** 回路に合わせる(fitView)だけが下回れる倍率。広い回路をスマホの幅に収めるため(T179)。 */
export const FIT_MIN_SCALE = 0.3;

/** 表示領域の端から使わない幅(画面 px)。右下のボタン群の帯などを避けるのに使う。 */
export interface FitInsets {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/** 余白を引いたあとも、表示領域の縦横それぞれこの割合は使う(余白が大きすぎて潰れないように)。 */
const MIN_USABLE = 0.5;

/** bounds 全体が size から insets を除いた範囲に収まる表示(その範囲の中央寄せ)。 */
export function fitView(bounds: Rect, size: Size, insets: FitInsets = {}): ViewState {
  const usable = (len: number, a = 0, b = 0): { from: number; len: number } => {
    const want = Math.max(0, a) + Math.max(0, b);
    const k = want > len * (1 - MIN_USABLE) ? (len * (1 - MIN_USABLE)) / want : 1;
    return { from: Math.max(0, a) * k, len: len - want * k };
  };
  const ux = usable(size.w, insets.left, insets.right);
  const uy = usable(size.h, insets.top, insets.bottom);
  const scale = Math.min(MAX_SCALE, Math.max(FIT_MIN_SCALE, Math.min(ux.len / bounds.w, uy.len / bounds.h)));
  return {
    scale,
    x: bounds.x + bounds.w / 2 - (ux.from + ux.len / 2) / scale,
    y: bounds.y + bounds.h / 2 - (uy.from + uy.len / 2) / scale,
  };
}

/** anchor(画面 px)の下のワールド座標を動かさずに、factor 倍に拡大縮小する。 */
export function zoomAt(view: ViewState, factor: number, anchor: { x: number; y: number }): ViewState {
  const scale = Math.min(MAX_SCALE, Math.max(Math.min(MIN_SCALE, view.scale), view.scale * factor)); // 回路に合わせて 0.5 未満のときは、それより小さくはしない
  const wx = view.x + anchor.x / view.scale;
  const wy = view.y + anchor.y / view.scale;
  return { scale, x: wx - anchor.x / scale, y: wy - anchor.y / scale };
}

/** 画面 px の分だけ内容を動かす(ドラッグした向きに内容がついてくる)。 */
export function panBy(view: ViewState, dxPx: number, dyPx: number): ViewState {
  return { ...view, x: view.x - dxPx / view.scale, y: view.y - dyPx / view.scale };
}

/**
 * rect(ワールド座標)に margin(ワールド単位)の余白を足した範囲が表示に入るよう、拡大率はそのままで最小だけ動かす。
 * 入っていれば同じ view を返す。表示より大きいときは、範囲の左上を表示の左上に合わせる。
 */
export function revealRect(view: ViewState, rect: Rect, size: Size, margin: number): ViewState {
  const fit = (from: number, len: number, lo: number, span: number): number => {
    const a = from - margin;
    const b = from + len + margin;
    if (b - a > span || a < lo) return a; // 大きすぎるか、先頭側にはみ出す: 先頭を合わせる
    if (b > lo + span) return b - span; // 末尾側にはみ出す: 末尾を合わせる
    return lo;
  };
  const x = fit(rect.x, rect.w, view.x, size.w / view.scale);
  const y = fit(rect.y, rect.h, view.y, size.h / view.scale);
  return x === view.x && y === view.y ? view : { ...view, x, y };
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
 * 指が表示領域の外へ出ている間も 0(勢いで外まで滑った指で、表示が流れ続けないように)。
 */
export function autoPanDelta(pointer: { x: number; y: number }, size: Size): { dx: number; dy: number } {
  if (pointer.x < 0 || pointer.y < 0 || pointer.x > size.w || pointer.y > size.h) return { dx: 0, dy: 0 };
  const axis = (p: number, len: number): number => {
    if (p < AUTO_PAN_EDGE_PX) return AUTO_PAN_STEP_PX;
    if (p > len - AUTO_PAN_EDGE_PX) return -AUTO_PAN_STEP_PX;
    return 0;
  };
  return { dx: axis(pointer.x, size.w), dy: axis(pointer.y, size.h) };
}

/**
 * 自動パン: panBy と同じ向きに動かすが、盤(bounds)の縁が見えたらそこで止める(盤の外は見せない)。
 * もう縁の外まで見えている向きには動かさない(引き戻しもしない)。動かなければ同じ view を返す。
 */
export function panWithin(view: ViewState, dxPx: number, dyPx: number, bounds: Rect, size: Size): ViewState {
  const axis = (from: number, move: number, lo: number, len: number, span: number): number => {
    if (move > 0) return Math.max(from, Math.min(from + move, lo + len - span));
    if (move < 0) return Math.min(from, Math.max(from + move, lo));
    return from;
  };
  const x = axis(view.x, -dxPx / view.scale, bounds.x, bounds.w, size.w / view.scale);
  const y = axis(view.y, -dyPx / view.scale, bounds.y, bounds.h, size.h / view.scale);
  return x === view.x && y === view.y ? view : { ...view, x, y };
}
