/** 1 マスの大きさ(拡大率 1 のときの px)。盤面の描画はこの単位の「ワールド座標」で行う。 */
export const CELL = 40;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 盤面全体を囲む長方形(ワールド座標)。端の格子点のまわりに 0.75 マスの余白を付ける。 */
export function boardBounds(cols: number, rows: number): Rect {
  const pad = CELL * 0.75;
  return { x: -pad, y: -pad, w: (cols - 1) * CELL + pad * 2, h: (rows - 1) * CELL + pad * 2 };
}

/** 回転(時計回り、y は下向き)を適用する。model.ts の rotateOffset と同じ向き。 */
export function rotatePx(x: number, y: number, rot: number): [number, number] {
  let px = x;
  let py = y;
  for (let i = 0; i < rot / 90; i++) [px, py] = [-py, px];
  return [px, py];
}
