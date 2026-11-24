import { readProbe, sampleUniform } from '../sim/probe';
import type { Probe } from '../sim/probe';
import type { SimResult } from '../sim/types';

export type JudgeSpec =
  | { type: 'waveform'; tolerance: number } // 面 1〜8
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number }; // 面 9・10

export interface Target {
  samples: Float64Array[]; // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number; // ripple 判定用: 想定解の判定区間の平均値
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
  error: number; // waveform: プローブごとの E の最大 / ripple: |平均 − 目標| / |目標|
  perProbe: number[]; // waveform のみ。ripple では [error]
  ripple?: number; // ripple のみ(V)
  average?: number; // ripple のみ(V)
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

/** 1 プローブ分の E(二乗平均平方根 ÷ 目標の振り幅)。 */
function waveformError(player: Float64Array, target: Float64Array): number {
  const n = target.length;
  const { denom } = errorDenominator(target);

  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = player[i] - target[i];
    sq += d * d;
  }
  return Math.sqrt(sq / Math.max(1, n)) / denom;
}

function judgeWaveform(input: JudgeInput, tolerance: number): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean } {
  const { target, result, probes } = input;
  const perProbe = probes.map((probe, k) => {
    const player = sampleUniform(result.times, readProbe(result, probe), SAMPLE_COUNT);
    const goal = target.samples[k];
    if (!goal) throw new Error(`judge: target has no samples for probe ${k}`);
    return waveformError(player, goal);
  });
  const error = perProbe.reduce((m, e) => Math.max(m, e), 0);
  return { passed: false, ok: error <= tolerance, error, perProbe };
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
  const body =
    spec.type === 'waveform' ? judgeWaveform(input, spec.tolerance) : judgeRipple(input, spec);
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
