// キャリアのある面(刻み 1e-6 以下。T223)の音から電波の揺れを除く移動平均(純粋)。
/** 移動平均の窓の長さ(秒)。5 kHz の倍数(キャリア 20・25・40 kHz とその倍音)が消える。 */
export const SMOOTH_WINDOW_S = 2e-4;

/** 音から電波を除く面か(キャリアのある面 = 刻みが 1e-6 以下)。 */
export function needsCarrierSmoothing(dtS: number | undefined): boolean {
  return dtS !== undefined && dtS <= 1e-6;
}

/**
 * 中心をそろえた移動平均(窓は windowS 秒ぶんのステップ数。両端は窓を縮めて平均する)。生のステップの値で計算する。
 * 刻みは times の最初の 2 点の差から求める。
 */
export function movingAverage(times: Float64Array, values: Float64Array, windowS = SMOOTH_WINDOW_S): Float64Array {
  const n = Math.min(times.length, values.length);
  const out = new Float64Array(n);
  if (n < 2) {
    for (let i = 0; i < n; i++) out[i] = values[i] as number;
    return out;
  }
  const dt = (times[1] as number) - (times[0] as number);
  const w = Math.max(1, Math.round(windowS / dt));
  const lo = Math.floor(w / 2);
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = (prefix[i] as number) + (values[i] as number);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - lo);
    const b = Math.min(n, i - lo + w);
    out[i] = ((prefix[b] as number) - (prefix[a] as number)) / (b - a);
  }
  return out;
}
