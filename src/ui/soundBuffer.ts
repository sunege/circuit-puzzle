// 実験室の「音で聞く」(T99)。測った波形を、AudioBuffer に入れる値の並びにする(純粋)。
const RAMP_SECONDS = 0.005;
const PEAK = 0.8;

/**
 * 平均を引き、最大の絶対値が 0.8 になるようにそろえ、実時間(sampleRate)で並べ直す(線形補間)。
 * fullScaleV を渡すと(音の面。T196)最大の絶対値でそろえず、0.8 / fullScaleV の決まった倍率にして ±0.8 で切る(音量の違いを残す)。
 * 観測時間が minSeconds より短ければ、minSeconds 以上になるまで丸ごとくり返す(最後の回を途中で切らない)。最初と最後の 5 ms は音量を上げ下げする。
 */
/** 観測時間 duration の波を何回くり返すか: minSeconds 以上になる最小の回数(1 回以上)。 */
export function soundRepeats(duration: number, minSeconds = 1): number {
  if (!(duration > 0)) return 1;
  return Math.max(1, Math.ceil(minSeconds / duration - 1e-9));
}

export function toSoundSamples(times: Float64Array, values: Float64Array, sampleRate: number, minSeconds = 1, fullScaleV?: number): Float32Array<ArrayBuffer> {
  const n = Math.min(times.length, values.length);
  if (n < 2 || !(sampleRate > 0)) return new Float32Array(Math.max(0, Math.round(sampleRate * minSeconds)));
  const t0 = times[0] as number;
  const duration = (times[n - 1] as number) - t0;
  const total = Math.max(1, Math.round(sampleRate * (duration > 0 ? duration * soundRepeats(duration, minSeconds) : minSeconds)));
  const out = new Float32Array(total);
  if (!(duration > 0)) return out;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += values[i] as number;
  mean /= n;
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs((values[i] as number) - mean));
  if (peak < 1e-6) return out;
  const fixed = fullScaleV !== undefined && fullScaleV > 0;
  const gain = fixed ? PEAK / fullScaleV : PEAK / peak;

  let j = 0; // times[j] <= t < times[j+1]
  for (let k = 0; k < total; k++) {
    const t = (k / sampleRate) % duration;
    if (t < (times[j] as number) - t0) j = 0;
    while (j < n - 2 && (times[j + 1] as number) - t0 <= t) j++;
    const ta = (times[j] as number) - t0;
    const tb = (times[j + 1] as number) - t0;
    const f = tb > ta ? Math.min(1, Math.max(0, (t - ta) / (tb - ta))) : 0;
    const v = (values[j] as number) * (1 - f) + (values[j + 1] as number) * f;
    const x = (v - mean) * gain;
    out[k] = fixed ? Math.max(-PEAK, Math.min(PEAK, x)) : x;
  }
  const ramp = Math.min(Math.floor(sampleRate * RAMP_SECONDS), Math.floor(total / 2));
  for (let i = 0; i < ramp; i++) {
    const g = i / ramp;
    out[i] = (out[i] as number) * g;
    out[total - 1 - i] = (out[total - 1 - i] as number) * g;
  }
  return out;
}
