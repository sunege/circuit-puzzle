// 波形のスペクトル(FFT。T130)。純粋。

/** 長さ 2 のべき乗の複素列をその場で FFT(正方向。X_k = Σ x_n e^{-2πikn/N})。 */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n < 2) return;
  if ((n & (n - 1)) !== 0 || im.length !== n) throw new Error('fft: 長さは 2 のべき乗で、re と im は同じ長さ');
  // ビット反転
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const a = i + k;
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

export interface Spectrum {
  /** 周波数の間隔 [Hz] = 1 / 区間の長さ */
  df: number;
  /** amp[k] は k·df [Hz] の振幅(amp[0] は平均の絶対値)。長さ n/2 + 1 */
  amp: Float64Array;
}

/** t0〜t1 を n 点に線形補間で取り直し、平均を引き、ハン窓をかけて FFT する。 */
export function spectrum(times: ArrayLike<number>, values: ArrayLike<number>, t0: number, t1: number, n = 8192): Spectrum {
  const span = t1 - t0;
  const m = Math.min(times.length, values.length);
  const x = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (span * i) / n;
    while (j < m - 2 && times[j + 1] < t) j++;
    if (m === 0) break;
    if (m === 1 || t <= times[0]) x[i] = values[0];
    else if (t >= times[m - 1]) x[i] = values[m - 1];
    else {
      const ta = times[j];
      const tb = times[j + 1];
      const k = tb > ta ? (t - ta) / (tb - ta) : 0;
      x[i] = values[j] + (values[j + 1] - values[j]) * k;
    }
  }
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i];
  mean /= n;
  const im = new Float64Array(n);
  let wsum = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    wsum += w;
    x[i] = (x[i] - mean) * w;
  }
  fft(x, im);
  const amp = new Float64Array(n / 2 + 1);
  amp[0] = Math.abs(mean);
  for (let k = 1; k <= n / 2; k++) amp[k] = (2 * Math.hypot(x[k], im[k])) / wsum;
  return { df: span > 0 ? 1 / span : 0, amp };
}

/** 描く周波数の上限 [Hz]。シミュレーションの刻みの 1/2 周期より上は意味がない。 */
export const nyquist = (dtSim: number, df: number, n: number): number => Math.min((n / 2) * df, 0.5 / dtSim);

/** 振幅 → dBV(1e-6 V 未満は −120)。 */
export const dbv = (a: number): number => 20 * Math.log10(Math.max(a, 1e-6));

/** 周波数 f に最も近い点の前後 2 点のうち最大の点。 */
export function spectrumPeak(sp: Spectrum, f: number): { f: number; a: number } {
  const last = sp.amp.length - 1;
  const k0 = Math.min(last, Math.max(1, Math.round(f / sp.df)));
  let best = k0;
  for (let k = Math.max(1, k0 - 2); k <= Math.min(last, k0 + 2); k++) if (sp.amp[k] > sp.amp[best]) best = k;
  return { f: best * sp.df, a: sp.amp[best] };
}
