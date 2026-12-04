import { describe, expect, it } from 'vitest';
import { envelopeBins } from '../judge/envelope';
import { measureOscillation } from '../judge/judge';
import { simulate } from './transient';
import type { ElementSpec, SimResult } from './types';

const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const bat = (id: string, pos: number, volts: number): ElementSpec => ({ kind: 'battery', id, pos, neg: 0, volts });
const ac = (id: string, pos: number, amplitude: number, hz: number, wave: 'sine' | 'triangle' = 'sine'): ElementSpec => ({
  kind: 'acSource',
  id,
  pos,
  neg: 0,
  amplitude,
  hz,
  wave,
});
const mul = (x: number, y: number, out: number): ElementSpec => ({ kind: 'multiplier', id: 'm', x, y, out });
const opamp = (id: string, plus: number, minus: number, out: number): ElementSpec => ({ kind: 'opamp', id, plus, minus, out });

/** 相対 ±0.1%(1e-3 未満の値は ±1e-6) */
const near = (actual: number, expected: number, rel = 1e-3): void => {
  const tol = Math.abs(expected) < 1e-3 ? 1e-6 : Math.abs(expected) * rel;
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
};

describe('掛け算器', () => {
  it('直流: 9 V × 5 V ÷ 10 が 1 ステップ遅れて出る', () => {
    const r = simulate(
      { nodeCount: 4, elements: [bat('b1', 1, 9), bat('b2', 2, 5), mul(1, 2, 3), R('rl', 3, 0, 1000)] },
      { duration: 0.003, dt: 1e-3 },
    );
    expect(r.voltages[3][0]).toBeCloseTo(0, 6);
    for (const n of [1, 2, 3]) near(r.voltages[3][n], 4.4955);
    near(r.currents['m:out'][1], 0.004496);
    for (const n of [0, 1, 2, 3]) expect(Math.abs(r.currents['b1'][n])).toBeLessThan(1e-9);
    expect(r.warnings).toEqual([]);
  });

  it('上限: 出力は ±9 V で切れ、1 ステップ遅れる', () => {
    const r = simulate({ nodeCount: 4, elements: [ac('a', 1, 20, 50), bat('b', 2, 9), mul(1, 2, 3)] }, { duration: 0.02, dt: 1e-4 });
    near(Math.max(...r.voltages[3]), 9);
    near(Math.min(...r.voltages[3]), -9);
    near(r.voltages[3][10], 5.0218);
  });

  it('リングモジュレーター: 440 Hz × 620 Hz', () => {
    const r = simulate({ nodeCount: 4, elements: [ac('a', 1, 9, 440), ac('b', 2, 9, 620), mul(1, 2, 3)] }, { duration: 0.05, dt: 2e-5 });
    near(Math.max(...Array.from(r.voltages[3], Math.abs)), 8.086);
    near(r.voltages[3][615], -3.0301);
    expect(r.voltages[3][0]).toBeCloseTo(0, 6);
    expect(r.voltages[3][1]).toBeCloseTo(0, 6);
  });

  it('VCA: エンベロープで三角波の大きさが変わる', () => {
    const els: ElementSpec[] = [
      ac('a', 1, 5, 440, 'triangle'),
      bat('b', 2, 9),
      {
        kind: 'switch',
        id: 's',
        a: 2,
        b: 3,
        events: [
          { t: 0.05, closed: true },
          { t: 0.3, closed: false },
        ],
      },
      { kind: 'diode', id: 'd', anode: 3, cathode: 4 },
      R('r1', 4, 5, 1000),
      { kind: 'capacitor', id: 'c', a: 5, b: 0, farads: 10e-6 },
      R('r2', 5, 0, 10000),
      mul(1, 5, 6),
    ];
    const r = simulate({ nodeCount: 7, elements: els }, { duration: 0.6, dt: 2e-5 });
    const hi = envelopeBins(r.times, r.voltages[6], 0.6, 200).hi;
    const want: Array<[number, number]> = [
      [10, 0],
      [20, 2.705],
      [40, 3.75],
      [100, 3.694],
      [110, 2.757],
      [130, 1.503],
      [150, 0.824],
      [190, 0.25],
    ];
    // 区間 10(スイッチが閉じる前)は 0.000 と表記された値。実測 1.1e-5 V(スイッチの開放抵抗のもれ)なので絶対誤差 5e-4 で見る
    expect(Math.abs(hi[10])).toBeLessThan(5e-4);
    for (const [bin, v] of want.slice(1)) near(hi[bin], v, 5e-3);
  });

  it('電圧で高さが変わる VCO', () => {
    const want: Array<[number, number]> = [
      [1, 480.8],
      [2, 961.5],
      [4.5, 2083.3],
      [9, 4166.7],
    ];
    for (const [cv, hz] of want) {
      const els: ElementSpec[] = [
        opamp('u1', 3, 0, 1),
        R('ra', 3, 2, 10000),
        R('rb', 3, 1, 20000),
        mul(1, 6, 7),
        opamp('u2', 0, 4, 2),
        R('ri', 7, 4, 1000),
        { kind: 'capacitor', id: 'c', a: 4, b: 2, farads: 0.1e-6 },
        bat('cv', 6, cv),
      ];
      const r: SimResult = simulate({ nodeCount: 8, elements: els }, { duration: 0.1, dt: 2e-5 });
      near(measureOscillation(r.times, r.voltages[1], 0.03).hz ?? NaN, hz, 5e-3);
      expect(r.warnings).toEqual([]);
    }
  });
});
