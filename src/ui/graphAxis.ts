// グラフの目盛り・縦軸まわりの小さな純粋関数。graph.ts から再び export している。
import { errorDenominator } from '../judge/judge';
import { formatQuantity } from './format';

/** lo〜hi を 1・2・5 刻みの「きりのよい」目盛りで覆う。 */
export function niceTicks(lo: number, hi: number, maxCount = 5): number[] {
  const span = hi - lo;
  if (!(span > 0) || !Number.isFinite(span)) return [lo];
  const rough = span / Math.max(1, maxCount - 1);
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const f = rough / pow;
  const step = (f <= 1.5 ? 1 : f <= 3 ? 2 : f <= 7 ? 5 : 10) * pow;
  const ticks: number[] = [];
  const first = Math.ceil(lo / step - 1e-9) * step;
  // 足し算をくり返すと 0 が 6.9e-18 のようになるので、掛け算で作る
  for (let i = 0; ; i++) {
    const v = first + i * step;
    if (v > hi + step * 1e-9) break;
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10)));
  }
  return ticks;
}

/** 許容幅の帯の半分の幅(目標の単位)。judge の誤差の分母と同じ決め方: 振り幅、なければ |平均|。 */
export function bandHalfWidth(target: ArrayLike<number>, tolerance: number): number {
  if (target.length === 0) return 0;
  return tolerance * errorDenominator(target).denom;
}

/** 縦軸を切ったときの札の値(1000 V 以上は kV、1000 mA 以上は A)。v は内部値(V か A)。 */
export function clipLabel(v: number, unit: 'V' | 'mA'): string {
  const shown = unit === 'mA' ? v * 1000 : v;
  if (Math.abs(shown) >= 1000) return `${Number((shown / 1000).toPrecision(2))} ${unit === 'mA' ? 'A' : 'kV'}`;
  return formatQuantity(v, unit);
}
