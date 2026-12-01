// 実験室の自動測定(T128)。見えている区間の波形から最大・最小・p-p・平均・実効値・周波数を出す。純粋。
export interface WaveStats {
  max: number;
  min: number;
  pp: number;
  /** 区間の台形の平均 */
  mean: number;
  /** 0 を基準にした実効値(平均を引かない) */
  rms: number;
  /** 上向きの横切りの周期から。3 回未満・p-p < 1 mV なら null */
  hz: number | null;
}

/** この p-p 未満は周波数を出さない(ほぼ直流)。 */
const MIN_PP_FOR_HZ = 1e-3;
/** 周波数を出すのに要る上向きの横切りの回数。 */
const MIN_CROSSINGS = 3;
/** ヒステリシス(p-p に対する割合)。 */
const HYSTERESIS = 0.1;

/** times の昇順の列から、t0 ≤ t ≤ t1 のステップの範囲 [i0, i1](両端を含む)。 */
function rangeOf(times: ArrayLike<number>, t0: number, t1: number): [number, number] | null {
  const eps = 1e-9 * Math.max(1, Math.abs(t1 - t0));
  let i0 = -1;
  let i1 = -1;
  for (let i = 0; i < times.length; i++) {
    if (times[i] < t0 - eps) continue;
    if (times[i] > t1 + eps) break;
    if (i0 < 0) i0 = i;
    i1 = i;
  }
  return i0 >= 0 && i1 > i0 ? [i0, i1] : null;
}

/** 区間 [t0, t1] のステップが 2 未満なら null。 */
export function measureWave(times: ArrayLike<number>, values: ArrayLike<number>, t0: number, t1: number): WaveStats | null {
  const r = rangeOf(times, t0, t1);
  if (!r) return null;
  const [i0, i1] = r;
  let max = -Infinity;
  let min = Infinity;
  let area = 0;
  let area2 = 0;
  for (let i = i0; i <= i1; i++) {
    const v = values[i];
    if (v > max) max = v;
    if (v < min) min = v;
    if (i < i1) {
      const dt = times[i + 1] - times[i];
      area += ((v + values[i + 1]) / 2) * dt;
      area2 += ((v * v + values[i + 1] * values[i + 1]) / 2) * dt;
    }
  }
  const span = times[i1] - times[i0];
  if (!(span > 0)) return null;
  const mean = area / span;
  const rms = Math.sqrt(Math.max(0, area2 / span));
  const pp = max - min;
  return { max, min, pp, mean, rms, hz: pp < MIN_PP_FOR_HZ ? null : frequency(times, values, i0, i1, mean, pp) };
}

/** 平均を p-p の 10% のヒステリシスで上向きに横切る時刻(線形補間)から周波数を出す。 */
function frequency(times: ArrayLike<number>, values: ArrayLike<number>, i0: number, i1: number, mean: number, pp: number): number | null {
  const h = pp * HYSTERESIS;
  const crossings: number[] = [];
  let low = false;
  let lastBelow = i0; // 最後に mean 未満だったステップ
  for (let i = i0; i <= i1; i++) {
    const v = values[i];
    if (v < mean) lastBelow = i;
    if (v < mean - h) low = true;
    else if (low && v > mean + h) {
      // lastBelow と、その次で mean を超えたステップの間を補間する
      const a = lastBelow;
      const b = Math.min(i, a + 1);
      const va = values[a];
      const vb = values[b];
      crossings.push(vb === va ? times[b] : times[a] + ((mean - va) / (vb - va)) * (times[b] - times[a]));
      low = false;
    }
  }
  if (crossings.length < MIN_CROSSINGS) return null;
  const span = crossings[crossings.length - 1] - crossings[0];
  return span > 0 ? (crossings.length - 1) / span : null;
}

/** 「1.23 V」「−45.0 mV」。unit は V か A。 */
function formatLevel(x: number, unit: 'V' | 'A'): string {
  const v = Math.abs(x) < 1e-12 ? 0 : x;
  const abs = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (abs === 0) return `0 ${unit}`;
  if (abs < 1) return `${sign}${Number((abs * 1e3).toPrecision(3))} m${unit}`;
  return `${sign}${abs >= 1000 ? abs.toFixed(0) : abs.toPrecision(3)} ${unit}`;
}

/** 「50.0 Hz」「1.20 kHz」。 */
const formatHz = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toPrecision(3)} kHz` : `${hz.toPrecision(3)} Hz`);

/** 表の行(6 行)。 */
export function formatStats(stats: WaveStats, unit: 'V' | 'A'): { label: string; value: string }[] {
  return [
    { label: '最大', value: formatLevel(stats.max, unit) },
    { label: '最小', value: formatLevel(stats.min, unit) },
    { label: 'p-p', value: formatLevel(stats.pp, unit) },
    { label: '平均', value: formatLevel(stats.mean, unit) },
    { label: '実効値', value: formatLevel(stats.rms, unit) },
    { label: '周波数', value: stats.hz === null ? '—' : formatHz(stats.hz) },
  ];
}
