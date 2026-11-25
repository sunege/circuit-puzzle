import { describe, expect, it } from 'vitest';
import { judge, measureOscillation, oscillationError, windowStartIndex } from './judge';
import type { JudgeInput, JudgeSpec, Target } from './judge';
import { sampleUniform } from '../sim/probe';
import type { SimResult } from '../sim/types';

const STEPS = 1000; // 1 ms 刻みで 1 秒

/** 時刻配列と節点 1.. の電圧列から SimResult を組み立てる。 */
function makeResult(nodeSeries: Float64Array[], short: SimResult['short'] = null): SimResult {
  const times = new Float64Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) times[i] = i / STEPS;
  return {
    times,
    voltages: [new Float64Array(STEPS + 1), ...nodeSeries],
    currents: {},
    short,
    spark: null,
    warnings: [],
  };
}

function series(f: (t: number) => number): Float64Array {
  const out = new Float64Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) out[i] = f(i / STEPS);
  return out;
}

/** 目標の 200 点(プレイヤー側と同じ sampleUniform で作る)。 */
function targetSamples(f: (t: number) => number): Float64Array {
  const times = series((t) => t);
  return sampleUniform(times, series(f), 200);
}

// 振り幅 2 V の正弦波(max − min = 2)
const wave = (t: number): number => 1 + Math.sin(2 * Math.PI * 2 * t);
const waveTarget: Target = { samples: [targetSamples(wave)], referenceCost: 10 };
const waveSpec: JudgeSpec = { type: 'waveform', tolerance: 0.05 };

function run(input: Partial<JudgeInput> & Pick<JudgeInput, 'result'>) {
  return judge({
    spec: waveSpec,
    target: waveTarget,
    probes: [{ kind: 'voltage', node: 1 }],
    playerCost: 10,
    ...input,
  });
}

describe('judge: waveform', () => {
  it('目標と同じ波形 → E = 0、星 3 つ', () => {
    const r = run({ result: makeResult([series(wave)]) });
    expect(r.error).toBeCloseTo(0, 6);
    expect(r.passed).toBe(true);
    expect(r.stars).toEqual({ clear: true, precision: true, cost: true });
    expect(r.short).toBe(false);
  });

  it('振り幅の 4% ずらす → passed、precision なし', () => {
    const r = run({ result: makeResult([series((t) => wave(t) + 0.08)]) });
    expect(r.error).toBeCloseTo(0.04, 3);
    expect(r.passed).toBe(true);
    expect(r.stars.precision).toBe(false);
    expect(r.stars.clear).toBe(true);
  });

  it('振り幅の 6% ずらす → passed でない', () => {
    const r = run({ result: makeResult([series((t) => wave(t) + 0.12)]) });
    expect(r.error).toBeCloseTo(0.06, 3);
    expect(r.passed).toBe(false);
    expect(r.stars).toEqual({ clear: false, precision: false, cost: false });
  });

  it('直流(目標 3 V)で 3.1 V → E ≈ 0.0333、passed', () => {
    const target: Target = { samples: [new Float64Array(200).fill(3)], referenceCost: 1 };
    const r = run({ target, result: makeResult([series(() => 3.1)]) });
    expect(r.error).toBeCloseTo(0.1 / 3, 6);
    expect(r.passed).toBe(true);
  });

  it('プローブ 2 つ: 片方一致・片方 6% ずれ → passed でない、error は大きい方', () => {
    const target: Target = { samples: [targetSamples(wave), targetSamples(wave)], referenceCost: 10 };
    const r = run({
      target,
      probes: [
        { kind: 'voltage', node: 1 },
        { kind: 'voltage', node: 2 },
      ],
      result: makeResult([series(wave), series((t) => wave(t) + 0.12)]),
    });
    expect(r.perProbe[0]).toBeCloseTo(0, 6);
    expect(r.perProbe[1]).toBeCloseTo(0.06, 3);
    expect(r.error).toBeCloseTo(r.perProbe[1], 12);
    expect(r.passed).toBe(false);
  });

  it('short があると波形が一致していても passed でない', () => {
    const r = run({
      result: makeResult([series(wave)], { t: 0.5, elementId: 'b1', amps: 1e6 }),
    });
    expect(r.error).toBeCloseTo(0, 6);
    expect(r.short).toBe(true);
    expect(r.passed).toBe(false);
    expect(r.stars).toEqual({ clear: false, precision: false, cost: false });
  });

  it('playerCost が referenceCost を超えると cost の星だけ取れない', () => {
    const r = run({ result: makeResult([series(wave)]), playerCost: 11 });
    expect(r.stars).toEqual({ clear: true, precision: true, cost: false });
  });

  it('playerCost が referenceCost ちょうどなら cost の星が取れる', () => {
    const r = run({ result: makeResult([series(wave)]), playerCost: 10 });
    expect(r.stars.cost).toBe(true);
  });

  it('電流プローブも読める', () => {
    const result = makeResult([]);
    result.currents['a1'] = series(wave);
    const r = run({ result, probes: [{ kind: 'current', elementId: 'a1' }] });
    expect(r.error).toBeCloseTo(0, 6);
  });
});

describe('judge: ripple', () => {
  const spec: JudgeSpec = { type: 'ripple', fromS: 0.5, tolerance: 0.05, rippleMaxV: 0.5 };
  const target: Target = { samples: [], average: 5, referenceCost: 10 };
  const probes = [{ kind: 'voltage' as const, node: 1 }];
  // fromS 以降: 5 V ± ripple/2 の三角ではなく矩形で単純化
  const makeOut = (avg: number, amp: number, early = 0) =>
    series((t) => (t < 0.5 ? avg + early : avg + (Math.round(t * 1000) % 2 === 0 ? amp : -amp)));

  it('平均が 3% 以内・ripple が上限以下 → passed', () => {
    const r = judge({ spec, target, probes, playerCost: 5, result: makeResult([makeOut(5.15, 0.2)]) });
    expect(r.average).toBeCloseTo(5.15, 2);
    expect(r.ripple).toBeCloseTo(0.4, 6);
    expect(r.error).toBeCloseTo(0.03, 2);
    expect(r.perProbe).toEqual([r.error]);
    expect(r.passed).toBe(true);
    expect(r.stars.precision).toBe(false);
    expect(r.stars.cost).toBe(true);
  });

  it('ripple が上限超え → passed でない', () => {
    const r = judge({ spec, target, probes, playerCost: 5, result: makeResult([makeOut(5, 0.3)]) });
    expect(r.ripple).toBeCloseTo(0.6, 6);
    expect(r.passed).toBe(false);
  });

  it('平均が 5% を超えると passed でない', () => {
    const r = judge({ spec, target, probes, playerCost: 5, result: makeResult([makeOut(5.4, 0.1)]) });
    expect(r.error).toBeCloseTo(0.08, 2);
    expect(r.passed).toBe(false);
  });

  it('fromS より前の大きな揺れは無視される', () => {
    const out = series((t) => (t < 0.5 ? 20 * Math.sin(100 * t) : 5));
    const r = judge({ spec, target, probes, playerCost: 5, result: makeResult([out]) });
    expect(r.ripple).toBeCloseTo(0, 9);
    expect(r.average).toBeCloseTo(5, 9);
    expect(r.passed).toBe(true);
    expect(r.stars).toEqual({ clear: true, precision: true, cost: true });
  });

  it('short があると passed でない', () => {
    const r = judge({
      spec,
      target,
      probes,
      playerCost: 5,
      result: makeResult([series(() => 5)], { t: 0.1, elementId: 'b1', amps: 1e6 }),
    });
    expect(r.short).toBe(true);
    expect(r.passed).toBe(false);
  });
});

describe('judge: waveform の fromS(T49)', () => {
  // 0.5 s より前だけ大きく違う波(目標 + 3 V)
  const earlyOff = (t: number): number => (t < 0.5 ? wave(t) + 3 : wave(t));

  it('fromS なしでは不合格、fromS = 0.5 なら合格', () => {
    const result = makeResult([series(earlyOff)]);
    expect(run({ result }).passed).toBe(false);
    const r = run({ result, spec: { type: 'waveform', tolerance: 0.05, fromS: 0.5 } });
    expect(r.error).toBeCloseTo(0, 6);
    expect(r.passed).toBe(true);
  });

  it('分母は判定区間の目標の振り幅', () => {
    // 判定区間(0.5 s 以降)の目標は 1 V 一定 → 分母は |平均| = 1。出力 1.04 V → E = 0.04
    const goal = (t: number): number => (t < 0.5 ? 10 * t : 1);
    const target: Target = { samples: [targetSamples(goal)], referenceCost: 10 };
    const r = run({ target, spec: { type: 'waveform', tolerance: 0.05, fromS: 0.5 }, result: makeResult([series((t) => (t < 0.5 ? 0 : 1.04))]) });
    expect(r.error).toBeCloseTo(0.04, 6);
  });

  it('windowStartIndex: 時刻が fromS 以上の最初の点', () => {
    expect(windowStartIndex(200, 1, undefined)).toBe(0);
    expect(windowStartIndex(200, 1, 0)).toBe(0);
    expect(windowStartIndex(201, 1, 0.5)).toBe(100);
    expect(windowStartIndex(200, 1, 0.5)).toBe(100); // 99.5 → 100
    expect(windowStartIndex(200, 1, 2)).toBe(199);
  });
});

describe('judge: oscillation(T49)', () => {
  const STEPS2 = 2000; // 1 ms 刻みで 2 秒
  const times = Float64Array.from({ length: STEPS2 + 1 }, (_, i) => i / 1000);
  const square = (period: number, phase = 0) =>
    Float64Array.from(times, (t) => (((t + phase) / period) % 1 < 0.5 ? 9 : -9));
  const result = (v: Float64Array): SimResult => ({
    times,
    voltages: [new Float64Array(STEPS2 + 1), v],
    currents: {},
    short: null,
    spark: null,
    warnings: [],
  });
  const spec: JudgeSpec = { type: 'oscillation', fromS: 0.5, tolerance: 0.05 };
  const goal = measureOscillation(times, square(0.2), 0.5);
  const target: Target = { samples: [], oscillation: [{ hz: goal.hz ?? 0, pp: goal.pp }], referenceCost: 10 };
  const runOsc = (v: Float64Array) =>
    judge({ spec, target, probes: [{ kind: 'voltage', node: 1 }], playerCost: 10, result: result(v) });

  it('measureOscillation: 周期 0.2 s・±9 V の方形波 → 5 Hz・18 V', () => {
    // 方形波の切り替わりは 1 ms 刻みに丸まるので、相対誤差で比べる
    expect(Math.abs((goal.hz ?? 0) - 5) / 5).toBeLessThan(1e-3);
    expect(goal.pp).toBeCloseTo(18, 9);
  });

  it('measureOscillation: 正弦波の周波数と振れ幅', () => {
    const v = Float64Array.from(times, (t) => 2 + 3 * Math.sin(2 * Math.PI * 7 * t));
    const st = measureOscillation(times, v, 0.3);
    expect(st.hz).not.toBeNull();
    expect(Math.abs((st.hz ?? 0) - 7) / 7).toBeLessThan(1e-3);
    expect(st.pp).toBeCloseTo(6, 2);
  });

  it('measureOscillation: 横切りが 2 回未満なら発振していない', () => {
    expect(measureOscillation(times, Float64Array.from(times, () => 4), 0.5).hz).toBeNull();
    // 1 回だけ上がる段
    expect(measureOscillation(times, Float64Array.from(times, (t) => (t < 1 ? 0 : 5)), 0.5).hz).toBeNull();
    // 判定区間に点がない
    expect(measureOscillation(times, square(0.2), 5)).toEqual({ hz: null, pp: 0 });
  });

  it('位相を 0.05 s ずらした同じ波は合格', () => {
    const r = runOsc(square(0.2, 0.05));
    expect(r.error).toBeLessThan(0.01);
    expect(r.passed).toBe(true);
    expect(r.stars.precision).toBe(true);
    expect(Math.abs((r.oscillation?.[0].hz ?? 0) - 5) / 5).toBeLessThan(1e-3);
  });

  it('周期 0.22 s の波は不合格(誤差約 9%)', () => {
    const r = runOsc(square(0.22));
    expect(r.error).toBeCloseTo(1 - 0.2 / 0.22, 2);
    expect(r.passed).toBe(false);
  });

  it('直流は「発振していない」で誤差 1', () => {
    const r = runOsc(Float64Array.from(times, () => 3));
    expect(r.oscillation?.[0].hz).toBeNull();
    expect(r.error).toBe(1);
    expect(r.passed).toBe(false);
  });

  it('振れ幅の相対誤差も見る', () => {
    expect(oscillationError({ hz: 5, pp: 18 * 1.08 }, { hz: 5, pp: 18 })).toBeCloseTo(0.08, 9);
    expect(oscillationError({ hz: 5.1, pp: 18 * 1.01 }, { hz: 5, pp: 18 })).toBeCloseTo(0.02, 9);
  });
});
