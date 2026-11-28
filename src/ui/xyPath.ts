// XY 表示(T98)の点の列。純粋。

export interface XyPath {
  points: [number, number][];
  xRange: [number, number];
  yRange: [number, number];
}

/** 範囲に余白(幅の 5%)を足す。幅 0 なら ±0.5。 */
function padded(lo: number, hi: number): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [-0.5, 0.5];
  const span = hi - lo;
  if (span < 1e-12) return [lo - 0.5, hi + 0.5];
  return [lo - span * 0.05, hi + span * 0.05];
}

/**
 * 横 = x、縦 = y の点の列。maxPoints を超えるときは等間隔に間引く(最初と最後の点は残す)。
 * 範囲は点の最小〜最大に少し余白を足したもの(幅 0 なら ±0.5)。
 */
export function xyPath(x: Float64Array, y: Float64Array, maxPoints = 1000): XyPath {
  const n = Math.min(x.length, y.length);
  const m = Math.max(1, Math.min(n, Math.floor(maxPoints)));
  const points: [number, number][] = [];
  let xLo = Infinity;
  let xHi = -Infinity;
  let yLo = Infinity;
  let yHi = -Infinity;
  for (let i = 0; i < m && n > 0; i++) {
    const j = m > 1 ? Math.round((i * (n - 1)) / (m - 1)) : 0;
    const px = x[j];
    const py = y[j];
    points.push([px, py]);
    if (px < xLo) xLo = px;
    if (px > xHi) xHi = px;
    if (py < yLo) yLo = py;
    if (py > yHi) yHi = py;
  }
  return { points, xRange: padded(xLo, xHi), yRange: padded(yLo, yHi) };
}
