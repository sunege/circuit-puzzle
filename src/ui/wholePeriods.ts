// 発振の面の音のつなぎ目をなくすため、波を整数個の周期に切る(T227)。純粋な関数。

/**
 * 最大と最小の中間を下から上へ横切るステップ(`measureOscillation` と同じ向き)のうち、
 * 最初のステップから最後のステップの 1 つ前までを残す。横切りが 2 回未満なら切らずにそのまま返す。
 */
export function wholePeriods(wave: { times: Float64Array; values: Float64Array }): { times: Float64Array; values: Float64Array } {
  const n = Math.min(wave.times.length, wave.values.length);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = wave.values[i] as number;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!(max > min)) return wave;
  const mid = (max + min) / 2;
  const crossings: number[] = [];
  for (let i = 1; i < n; i++) {
    if ((wave.values[i - 1] as number) < mid && (wave.values[i] as number) >= mid) crossings.push(i);
  }
  if (crossings.length < 2) return wave;
  const first = crossings[0] as number;
  const last = crossings[crossings.length - 1] as number;
  return { times: wave.times.subarray(first, last), values: wave.values.subarray(first, last) };
}
