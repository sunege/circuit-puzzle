import { readProbe, sampleUniform } from '../sim/probe';
import type { Probe } from '../sim/probe';
import type { SimResult } from '../sim/types';

export type JudgeSpec =
  | { type: 'waveform'; tolerance: number; fromS?: number } // 面 1〜8。fromS があればその時刻以降の点だけで判定(T49)
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number } // 面 9・10
  | { type: 'oscillation'; fromS: number; tolerance: number } // 周波数と振れ幅で判定(位相は問わない。T49)
  | { type: 'answer'; fromS?: undefined }; // ブラックボックスの面(T106)。測るだけで合否は「答える」で決める

/** 発振の周波数と振れ幅。hz = null は発振していない(中間の高さを下から上へ横切るのが 2 回未満)。 */
export interface OscillationStats {
  hz: number | null;
  pp: number;
}

export interface Target {
  samples: Float64Array[]; // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number; // ripple 判定用: 想定解の判定区間の平均値
  oscillation?: { hz: number; pp: number }[]; // oscillation 判定用: 想定解のプローブごとの周波数と振れ幅
  referenceCost: number; // 想定解の合計コイン(固定部品を除く)
}

export interface JudgeInput {
  spec: JudgeSpec;
  target: Target;
  result: SimResult; // プレイヤー回路の結果
  probes: Probe[];
  playerCost: number;
}

export interface JudgeResult {
  passed: boolean;
  error: number; // waveform: プローブごとの E の最大 / ripple: |平均 − 目標| / |目標| / oscillation: 周波数・振れ幅の相対誤差の最大
  perProbe: number[]; // waveform・oscillation はプローブごと。ripple では [error]
  ripple?: number; // ripple のみ(V)
  average?: number; // ripple のみ(V)
  oscillation?: OscillationStats[]; // oscillation のみ。プレイヤーのプローブごとの周波数と振れ幅
  short: boolean;
  stars: { clear: boolean; precision: boolean; cost: boolean };
}

const SAMPLE_COUNT = 200;
const PRECISION_LIMIT = 0.01;

/**
 * 目標の 200 点から、誤差の分母を決める。振り幅 (max − min) を使い、それが 1e-6·max(1, |平均|) 未満なら |平均| を使う。
 * どちらも 0 なら 1。fromSpan = 振り幅を使ったか(目標が変化する波形か)。
 */
export function errorDenominator(target: ArrayLike<number>): { denom: number; fromSpan: boolean; span: number; mean: number } {
  const n = target.length;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = target[i];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  const mean = n > 0 ? sum / n : 0;
  const span = n > 0 ? max - min : 0;
  let denom = span;
  const fromSpan = denom >= 1e-6 * Math.max(1, Math.abs(mean));
  if (!fromSpan) denom = Math.abs(mean);
  if (denom === 0 || !Number.isFinite(denom)) denom = 1;
  return { denom, fromSpan, span, mean };
}

/**
 * 0〜totalS を等間隔に取った n 点(tᵢ = i·totalS/(n−1))のうち、時刻が fromS 以上の最初の点の番号。
 * fromS が省略・0 以下なら 0。判定・グラフ・手がかりが同じ区切りを使う。
 */
export function windowStartIndex(n: number, totalS: number, fromS: number | undefined): number {
  if (fromS === undefined || fromS <= 0 || n < 2 || !(totalS > 0)) return 0;
  const step = totalS / (n - 1);
  return Math.min(n - 1, Math.max(0, Math.ceil(fromS / step - 1e-9)));
}

/** 1 プローブ分の E(二乗平均平方根 ÷ 目標の振り幅)。player・target は同じ長さ(判定区間の点)。 */
function waveformError(player: ArrayLike<number>, target: ArrayLike<number>): number {
  const n = target.length;
  const { denom } = errorDenominator(target);

  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = player[i] - target[i];
    sq += d * d;
  }
  return Math.sqrt(sq / Math.max(1, n)) / denom;
}

function judgeWaveform(
  input: JudgeInput,
  spec: Extract<JudgeSpec, { type: 'waveform' }>,
): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean } {
  const { target, result, probes } = input;
  const totalS = result.times[result.times.length - 1] ?? 0;
  const from = windowStartIndex(SAMPLE_COUNT, totalS, spec.fromS);
  const perProbe = probes.map((probe, k) => {
    const player = sampleUniform(result.times, readProbe(result, probe), SAMPLE_COUNT);
    const goal = target.samples[k];
    if (!goal) throw new Error(`judge: target has no samples for probe ${k}`);
    return waveformError(player.subarray(from), goal.subarray(from));
  });
  const error = perProbe.reduce((m, e) => Math.max(m, e), 0);
  return { passed: false, ok: error <= spec.tolerance, error, perProbe };
}

/**
 * 全ステップのうち時刻が fromS 以上の区間で、振れ幅(最大 − 最小)と周波数を求める。
 * 周波数は、中間の高さ (最大 + 最小)/2 を下から上へ横切る時刻(線形補間)を集め、
 * 周期 = (最後 − 最初)/(回数 − 1) の逆数。横切りが 2 回未満なら hz = null(発振していない)。
 */
export function measureOscillation(times: ArrayLike<number>, values: ArrayLike<number>, fromS: number): OscillationStats {
  const n = Math.min(times.length, values.length);
  let start = 0;
  while (start < n && times[start] < fromS) start++;
  let min = Infinity;
  let max = -Infinity;
  for (let i = start; i < n; i++) {
    const v = values[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (start >= n) return { hz: null, pp: 0 };
  const pp = max - min;
  if (!(pp > 0) || !Number.isFinite(pp)) return { hz: null, pp: Number.isFinite(pp) ? pp : 0 };
  const mid = (max + min) / 2;
  let first = NaN;
  let last = NaN;
  let count = 0;
  for (let i = start + 1; i < n; i++) {
    const a = values[i - 1];
    const b = values[i];
    if (a < mid && b >= mid) {
      const t = times[i - 1] + ((times[i] - times[i - 1]) * (mid - a)) / (b - a);
      if (count === 0) first = t;
      last = t;
      count++;
    }
  }
  if (count < 2 || !(last > first)) return { hz: null, pp };
  return { hz: (count - 1) / (last - first), pp };
}

/** 1 プローブ分の発振の誤差。発振していなければ 1、それ以外は周波数・振れ幅の相対誤差の大きいほう。 */
export function oscillationError(player: OscillationStats, goal: { hz: number; pp: number }): number {
  if (player.hz === null) return 1;
  const rel = (x: number, g: number): number => (g === 0 ? Math.abs(x) : Math.abs(x - g) / Math.abs(g));
  return Math.max(rel(player.hz, goal.hz), rel(player.pp, goal.pp));
}

function judgeOscillation(
  input: JudgeInput,
  spec: Extract<JudgeSpec, { type: 'oscillation' }>,
): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean } {
  const { target, result, probes } = input;
  const goals = target.oscillation;
  if (!goals) throw new Error('judge: oscillation target needs oscillation');
  const stats = probes.map((probe) => measureOscillation(result.times, readProbe(result, probe), spec.fromS));
  const perProbe = stats.map((st, k) => {
    const goal = goals[k];
    if (!goal) throw new Error(`judge: target has no oscillation for probe ${k}`);
    return oscillationError(st, goal);
  });
  const error = perProbe.reduce((m, e) => Math.max(m, e), 0);
  return { passed: false, ok: error <= spec.tolerance, error, perProbe, oscillation: stats };
}

function judgeRipple(
  input: JudgeInput,
  spec: Extract<JudgeSpec, { type: 'ripple' }>,
): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean } {
  const { target, result, probes } = input;
  if (probes.length !== 1) throw new Error('judge: ripple needs exactly one probe');
  if (target.average === undefined) throw new Error('judge: ripple target needs average');
  const series = readProbe(result, probes[0]);
  let count = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < series.length; i++) {
    if (result.times[i] < spec.fromS) continue;
    const v = series[i];
    count++;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (count === 0) throw new Error('judge: no samples at or after fromS');
  const average = sum / count;
  const ripple = max - min;
  const goal = target.average;
  const error = goal === 0 ? Math.abs(average) : Math.abs(average - goal) / Math.abs(goal);
  return {
    passed: false,
    ok: error <= spec.tolerance && ripple <= spec.rippleMaxV,
    error,
    perProbe: [error],
    ripple,
    average,
  };
}

export function judge(input: JudgeInput): JudgeResult {
  const { spec, result, target, playerCost } = input;
  if (spec.type === 'answer') {
    // 測定では合否を出さない(答えは UI の「答える」で決める)
    return { passed: false, error: 0, perProbe: [], short: result.short !== null, stars: { clear: false, precision: false, cost: false } };
  }
  const body =
    spec.type === 'waveform'
      ? judgeWaveform(input, spec)
      : spec.type === 'ripple'
        ? judgeRipple(input, spec)
        : judgeOscillation(input, spec);
  const short = result.short !== null;
  const passed = body.ok && !short;
  const { ok: _ok, ...rest } = body;
  void _ok;
  return {
    ...rest,
    passed,
    short,
    stars: {
      clear: passed,
      precision: passed && body.error <= PRECISION_LIMIT,
      cost: passed && playerCost <= target.referenceCost,
    },
  };
}
