import { describe, expect, it } from 'vitest';
import { judge } from './judge';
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
