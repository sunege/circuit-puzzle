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

/** XY の 1 本の軸: 評価の測定点の番号・単位・倍率(電流は A → mA の 1000)。 */
export interface XyAxis {
  probe: number;
  unit: 'V' | 'mA';
  k: number;
}

/**
 * XY の軸の選び方(T294)。probes は評価の測定点の並び(電圧 → 電流)。
 * 電圧が 2 つ以上なら 横 = 1 つ目の電圧・縦 = 2 つ目の電圧。電圧が 1 つで電流計があれば 横 = その電圧・縦 = 1 つ目の電流計(mA)。
 * それ以外は null(XY は選べない)。
 */
export function xyAxes(probes: readonly { kind: string }[]): { x: XyAxis; y: XyAxis } | null {
  const volts: number[] = [];
  const currents: number[] = [];
  probes.forEach((p, i) => (p.kind === 'voltage' ? volts : p.kind === 'current' ? currents : []).push(i));
  const volt = (probe: number): XyAxis => ({ probe, unit: 'V', k: 1 });
  if (volts.length >= 2) return { x: volt(volts[0]), y: volt(volts[1]) };
  if (volts.length === 1 && currents.length >= 1) return { x: volt(volts[0]), y: { probe: currents[0], unit: 'mA', k: 1000 } };
  return null;
}
