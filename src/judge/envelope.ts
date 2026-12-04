// 包絡線(T219)。キャリアの振動を含む波を、観測時間を等分した区間ごとの最大・最小にする。純粋。

/** 区間ごとの最大(上の包絡線)と最小(下の包絡線)。 */
export interface EnvelopeBins {
  hi: Float64Array;
  lo: Float64Array;
}

/**
 * 0〜durationS を bins 個の区間に等分し、区間ごとに生の値の最大・最小を取る。
 * 区間 i は [i·T/bins, (i+1)·T/bins)。最後の区間は T を含む(T より後のステップは入れない)。
 * ステップが 1 つも入らない区間は、区間の中央の時刻を前後のステップで線形補間した値(hi = lo)。
 */
export function envelopeBins(times: ArrayLike<number>, values: ArrayLike<number>, durationS: number, bins: number): EnvelopeBins {
  const hi = new Float64Array(bins).fill(-Infinity);
  const lo = new Float64Array(bins).fill(Infinity);
  const n = Math.min(times.length, values.length);
  if (n === 0 || !(durationS > 0) || bins <= 0) return { hi: hi.fill(0), lo: lo.fill(0) };
  const scale = bins / durationS;
  for (let i = 0; i < n; i++) {
    const t = times[i];
    if (t < 0 || t > durationS * (1 + 1e-12)) continue;
    const b = Math.min(bins - 1, Math.floor(t * scale + 1e-9));
    const v = values[i];
    if (v > hi[b]) hi[b] = v;
    if (v < lo[b]) lo[b] = v;
  }
  let j = 0; // times[j] <= 中央 < times[j + 1]
  for (let b = 0; b < bins; b++) {
    if (lo[b] <= hi[b]) continue;
    const centre = (b + 0.5) / scale;
    while (j < n - 2 && times[j + 1] <= centre) j++;
    const ta = times[j];
    const tb = times[Math.min(j + 1, n - 1)];
    const va = values[j];
    const vb = values[Math.min(j + 1, n - 1)];
    const f = tb > ta ? Math.min(1, Math.max(0, (centre - ta) / (tb - ta))) : 0;
    hi[b] = lo[b] = va + (vb - va) * f;
  }
  return { hi, lo };
}
