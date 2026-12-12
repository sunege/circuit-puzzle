// 実験室のグラフの点列(T124)。出力・試しの線を、横 1 px ごとの最小・最大(ピーク検出)で取る。純粋。
import type { Probe } from '../sim/probe';
import { readProbe, sampleUniform } from '../sim/probe';
import type { SimResult } from '../sim/types';
import { sampleWindow } from './graphRange';
import type { Series, TimeWindow } from './graphRange';

export interface Envelope {
  min: Float64Array;
  max: Float64Array;
  /** 列の中央の時刻に最も近いステップの値 */
  mid: Float64Array;
}

/** 実験室の点列。values は mid(列の中央の値)。min・max は列の中の最小・最大。 */
export interface EnvSeries extends Series {
  min: Float64Array;
  max: Float64Array;
}

/** t が times(昇順)の何番目の手前か: times[i] <= t < times[i + 1] となる i(範囲外は端)。 */
function floorIndex(times: ArrayLike<number>, t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (times[m] <= t) lo = m;
    else hi = m;
  }
  return lo;
}

/**
 * t0〜t1 を cols 列に等分し、列ごとにその範囲のステップの最小・最大を取る。
 * ステップが入らない列は、列の中央の時刻を前後のステップで線形補間した値(min = max)。
 */
export function envelope(times: ArrayLike<number>, values: ArrayLike<number>, t0: number, t1: number, cols: number): Envelope {
  const min = new Float64Array(cols);
  const max = new Float64Array(cols);
  const mid = new Float64Array(cols);
  const n = Math.min(times.length, values.length);
  if (n === 0) return { min, max, mid };
  const width = (t1 - t0) / cols;
  let i = 0; // 次の列の最初のステップ
  for (let c = 0; c < cols; c++) {
    const a = t0 + width * c;
    const last = c === cols - 1; // 最後の列は t1 ちょうどのステップまで入れる(t1 より後は入れない。T126 の窓)
    const b = last ? t1 : t0 + width * (c + 1);
    while (i < n && times[i] < a) i++;
    const centre = a + width / 2;
    const j = floorIndex(times, centre);
    const k = j + 1 < n && Math.abs(times[j + 1] - centre) < Math.abs(centre - times[j]) ? j + 1 : j;
    mid[c] = values[k];
    let lo = Infinity;
    let hi = -Infinity;
    for (let m = i; m < n && (times[m] < b || (last && times[m] <= b)); m++) {
      const v = values[m];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (lo > hi) {
      // ステップが入らない列: 前後のステップで補間する
      const ja = Math.min(j, n - 1);
      const jb = Math.min(ja + 1, n - 1);
      const span = times[jb] - times[ja];
      const f = span > 0 ? Math.min(1, Math.max(0, (centre - times[ja]) / span)) : 0;
      lo = hi = values[ja] + (values[jb] - values[ja]) * f;
    }
    min[c] = lo;
    max[c] = hi;
  }
  return { min, max, mid };
}

export interface TraceOptions {
  durationS: number;
  /** ふつうの面の点数 */
  points: number;
  win: TimeWindow;
  /** 判定区間の拡大中(ripple の面) */
  judgeZoom: boolean;
  /** 判定区間の拡大の点数 */
  judgePoints: number;
  /** 実験室: 描画の枠の幅(px)。あれば列ごとの最小・最大で取る(judgeZoom でないとき) */
  envCols: number | null;
  /** 細かく計算し直した結果(T129)。あれば envCols の線は sim の代わりにこれで取る。 */
  refined?: RefinedTrace | null;
}

/** 細かく計算し直した窓の時刻と、測定点ごとの値(T129)。 */
export interface RefinedTrace {
  times: Float64Array;
  series: Float64Array[];
}

/** 測定点ごとの描く点列。実験室は EnvSeries(min・max 付き)、それ以外は 200 点などの等間隔の点列。 */
export function traceSeries(sim: SimResult, probes: Probe[], o: TraceOptions): Series[] {
  return probes.map((p, i): Series => {
    const rt = o.refined && !o.judgeZoom && o.envCols !== null ? o.refined : null;
    const fine = rt?.series[i];
    const v = fine ?? readProbe(sim, p);
    if (o.judgeZoom) return { t0: o.win.t0, t1: o.win.t1, values: sampleWindow(sim.times, v, o.win.t0, o.win.t1, o.judgePoints) };
    if (o.envCols === null) return { t0: 0, t1: o.durationS, values: sampleUniform(sim.times, v, o.points) };
    return envSeries(rt && fine ? rt.times : sim.times, v, o.win, o.envCols);
  });
}

/** 窓を cols 列に分けた最小・最大の点列。点は列の中央に置く。 */
export function envSeries(times: ArrayLike<number>, values: ArrayLike<number>, win: TimeWindow, cols: number): EnvSeries {
  const e = envelope(times, values, win.t0, win.t1, cols);
  const half = (win.t1 - win.t0) / cols / 2;
  return { t0: win.t0 + half, t1: win.t1 - half, values: e.mid, min: e.min, max: e.max };
}

/** 点列の最小・最大の元(EnvSeries なら min・max、そうでなければ values)。縦軸の範囲を決めるのに使う。 */
export function rangeValues(series: Series): ArrayLike<number>[] {
  const e = series as Partial<EnvSeries>;
  return e.min && e.max ? [e.min, e.max] : [series.values];
}

/** 列ごとに (x, max) → (x, min) とつなぐ折れ線の点。min = max の列は 1 点。 */
export function envelopePoints(series: Series, x: (i: number) => number, y: (v: number) => number): string[] | null {
  const e = series as Partial<EnvSeries>;
  if (!e.min || !e.max) return null;
  const out: string[] = [];
  for (let i = 0; i < e.max.length; i++) {
    const px = x(i).toFixed(1);
    const top = y(e.max[i]).toFixed(1);
    out.push(`${px},${top}`);
    const bottom = y(e.min[i]).toFixed(1);
    if (bottom !== top) out.push(`${px},${bottom}`);
  }
  return out;
}
