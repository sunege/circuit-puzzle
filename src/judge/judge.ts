import { readProbe, sampleUniform } from '../sim/probe';
import type { Probe } from '../sim/probe';
import type { SimResult } from '../sim/types';
import { envelopeBins } from './envelope';
import type { EnvelopeBins } from './envelope';

export type JudgeSpec =
  | { type: 'waveform'; tolerance: number; fromS?: number; precision?: number } // 面 1〜8。fromS があればその時刻以降の点だけで判定(T49)
  | { type: 'ripple'; fromS: number; tolerance: number; rippleMaxV: number } // 面 9・10
  | { type: 'oscillation'; fromS: number; tolerance: number } // 周波数と振れ幅で判定(位相は問わない。T49)
  | { type: 'envelope'; tolerance: number; fromS?: number; precision?: number } // キャリアのある面(T219)。200 区間ごとの最大・最小(包絡線)で判定
  | { type: 'answer'; fromS?: undefined } // ブラックボックスの面(T106)。測るだけで合否は「答える」で決める
  | { type: 'logic'; inputs: string[]; rows: LogicRow[]; fromS?: undefined }; // 論理の面(T113)。真理値表の行ごとに、測定点が 0 か 1 か

/** 真理値表の 1 行(T113)。atS の時刻に、入力が in(`inputs` の順)のとき、出力は out(測定点の順)であるべき。 */
export interface LogicRow {
  atS: number;
  in: (0 | 1)[];
  out: (0 | 1)[];
}

/** 論理の判定のしきい値(T113)。LOW 以下は 0、HIGH 以上は 1、その間は決まらない。PRECISION は精度の星の許容(想定解との差)。 */
export const LOGIC_HIGH_V = 3.5;
export const LOGIC_LOW_V = 1.5;
export const LOGIC_PRECISION_V = 0.5;

/** 電圧を 0 / 1 / 決まらない(null)にする。 */
export function logicBit(v: number): 0 | 1 | null {
  if (v >= LOGIC_HIGH_V) return 1;
  if (v <= LOGIC_LOW_V) return 0;
  return null;
}

/** times の中で t に最も近いステップの番号。 */
export function nearestStepIndex(times: ArrayLike<number>, t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && Math.abs(times[lo - 1] - t) <= Math.abs(times[lo] - t) ? lo - 1 : lo;
}

/** 行 × 測定点の、各 atS に最も近いステップの電圧。 */
export function logicVoltages(times: ArrayLike<number>, series: ArrayLike<number>[], rows: LogicRow[]): number[][] {
  return rows.map((row) => {
    const i = nearestStepIndex(times, row.atS);
    return series.map((s) => s[i] ?? 0);
  });
}

/** 発振の周波数と振れ幅。hz = null は発振していない(中間の高さを下から上へ横切るのが 2 回未満)。 */
export interface OscillationStats {
  hz: number | null;
  pp: number;
}

export interface Target {
  samples: Float64Array[]; // プローブごとの 200 点(グラフと waveform 判定用)
  average?: number; // ripple 判定用: 想定解の判定区間の平均値
  oscillation?: { hz: number; pp: number }[]; // oscillation 判定用: 想定解のプローブごとの周波数と振れ幅
  envelope?: EnvelopeBins[]; // envelope 判定用: プローブごとの、想定解の生の値の 200 区間ごとの最大・最小(T219)
  logicLevels?: number[][]; // logic 判定用: 行 × 測定点。想定解の、各 atS に最も近いステップの電圧(T113)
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
  error: number; // waveform・envelope: プローブごとの E の最大 / ripple: |平均 − 目標| / |目標| / oscillation: 周波数・振れ幅の相対誤差の最大
  perProbe: number[]; // waveform・envelope・oscillation はプローブごと。ripple では [error]
  ripple?: number; // ripple のみ(V)
  average?: number; // ripple のみ(V)
  oscillation?: OscillationStats[]; // oscillation のみ。プレイヤーのプローブごとの周波数と振れ幅
  logic?: LogicCell[][]; // logic のみ。行 × 測定点
  short: boolean;
  stars: { clear: boolean; precision: boolean; cost: boolean };
}

/** 論理の判定の 1 マス: 測った電圧・0/1/決まらない・out と合うか(T113)。 */
export interface LogicCell {
  v: number;
  bit: 0 | 1 | null;
  ok: boolean;
}

const SAMPLE_COUNT = 200;
export const PRECISION_LIMIT = 0.01; // 精度の星の誤差の上限の既定。waveform・envelope は precision で面ごとに変える(T225)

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

/** 包絡線の区間の数(区間 i は [i·T/200, (i+1)·T/200))。 */
export const ENVELOPE_BINS = SAMPLE_COUNT;

/** 包絡線の区間のうち、始まりの時刻が fromS 以上の最初の区間の番号(`windowStartIndex` と同じ区切り方)。 */
export function envelopeStartBin(bins: number, totalS: number, fromS: number | undefined): number {
  return Math.min(bins - 1, windowStartIndex(bins + 1, totalS, fromS));
}

/**
 * 1 プローブ分の包絡線の誤差(T219)。区間 from 以降で
 * √(Σ((hiP − hiT)² + (loP − loT)²) / (2·区間の数)) ÷ (目標の hi の最大 − lo の最小)。分母は errorDenominator に合わせる。
 */
export function envelopeError(player: EnvelopeBins, goal: EnvelopeBins, from = 0): number {
  const n = goal.hi.length - from;
  if (n <= 0) return 0;
  const both = new Float64Array(2 * n);
  both.set(goal.hi.subarray(from), 0);
  both.set(goal.lo.subarray(from), n);
  const { denom } = errorDenominator(both);
  let sq = 0;
  for (let i = from; i < goal.hi.length; i++) {
    const a = player.hi[i] - goal.hi[i];
    const b = player.lo[i] - goal.lo[i];
    sq += a * a + b * b;
  }
  return Math.sqrt(sq / (2 * n)) / denom;
}

function judgeEnvelope(
  input: JudgeInput,
  spec: Extract<JudgeSpec, { type: 'envelope' }>,
): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean } {
  const { target, result, probes } = input;
  const goals = target.envelope;
  if (!goals) throw new Error('judge: envelope target needs envelope');
  const totalS = result.times[result.times.length - 1] ?? 0;
  const from = envelopeStartBin(ENVELOPE_BINS, totalS, spec.fromS);
  const perProbe = probes.map((probe, k) => {
    const goal = goals[k];
    if (!goal) throw new Error(`judge: target has no envelope for probe ${k}`);
    return envelopeError(envelopeBins(result.times, readProbe(result, probe), totalS, ENVELOPE_BINS), goal, from);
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

function judgeLogic(
  input: JudgeInput,
  spec: Extract<JudgeSpec, { type: 'logic' }>,
): Omit<JudgeResult, 'short' | 'stars'> & { ok: boolean; exact: boolean } {
  const { target, result, probes } = input;
  const levels = target.logicLevels;
  if (!levels) throw new Error('judge: logic target needs logicLevels');
  const volts = logicVoltages(result.times, probes.map((p) => readProbe(result, p)), spec.rows);
  let bad = 0;
  let exact = true;
  const badPerProbe = probes.map(() => 0);
  const logic = spec.rows.map((row, r) =>
    probes.map((_, k): LogicCell => {
      const v = volts[r][k];
      const bit = logicBit(v);
      const ok = bit !== null && bit === row.out[k];
      if (!ok) {
        bad++;
        badPerProbe[k]++;
      }
      if (Math.abs(v - (levels[r]?.[k] ?? NaN)) > LOGIC_PRECISION_V) exact = false;
      return { v, bit, ok };
    }),
  );
  const rows = Math.max(1, spec.rows.length);
  const error = bad / (rows * Math.max(1, probes.length));
  return { passed: false, ok: bad === 0, exact, error, perProbe: badPerProbe.map((b) => b / rows), logic };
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

/** 精度の星の誤差の上限(waveform・envelope の precision。省略は 1%)。 */
export function precisionLimit(spec: JudgeSpec): number {
  return (spec.type === 'waveform' || spec.type === 'envelope') && spec.precision !== undefined ? spec.precision : PRECISION_LIMIT;
}

export function judge(input: JudgeInput): JudgeResult {
  const { spec, result, target, playerCost } = input;
  if (spec.type === 'answer') {
    // 測定では合否を出さない(答えは UI の「答える」で決める)
    return { passed: false, error: 0, perProbe: [], short: result.short !== null, stars: { clear: false, precision: false, cost: false } };
  }
  if (spec.type === 'logic') {
    const { ok, exact, ...rest } = judgeLogic(input, spec);
    const short = result.short !== null;
    const passed = ok && !short;
    return { ...rest, passed, short, stars: { clear: passed, precision: passed && exact, cost: passed && playerCost <= target.referenceCost } };
  }
  const body =
    spec.type === 'waveform'
      ? judgeWaveform(input, spec)
      : spec.type === 'envelope'
        ? judgeEnvelope(input, spec)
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
      precision: passed && body.error <= precisionLimit(spec),
      cost: passed && playerCost <= target.referenceCost,
    },
  };
}
