import type { NodeId, SimResult } from './types';

export type Probe = { kind: 'voltage'; node: NodeId } | { kind: 'current'; elementId: string };

/** 全ステップの値を返す。 */
export function readProbe(result: SimResult, probe: Probe): Float64Array {
  if (probe.kind === 'voltage') {
    const series = result.voltages[probe.node];
    if (!series) throw new Error(`readProbe: unknown node ${probe.node}`);
    return series;
  }
  const series = result.currents[probe.elementId];
  if (!series) throw new Error(`readProbe: no current recorded for ${probe.elementId}`);
  return series;
}

/**
 * tᵢ = from + i·(T−from)/(n−1)(T = 最後の時刻)に最も近いステップの値を n 点返す。from を省くと 0 から。
 * times は等間隔(simulate の出力)を前提とする。
 */
export function sampleUniform(times: Float64Array, values: Float64Array, n = 200, from = 0, to?: number): Float64Array {
  const out = new Float64Array(n);
  const last = times.length - 1;
  if (last < 0) return out;
  const total = times[last];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? from + (i * ((to ?? total) - from)) / (n - 1) : from;
    const idx = total > 0 ? Math.min(last, Math.max(0, Math.round((t / total) * last))) : 0;
    out[i] = values[idx];
  }
  return out;
}
