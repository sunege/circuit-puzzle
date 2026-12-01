import { describe, expect, it } from 'vitest';
import { labStageFor, parseLabSettings } from '../stages/lab';
import { simulate } from './transient';
import type { Netlist } from './types';

const rms = (a: Float64Array): number => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const rel = (a: number, b: number): number => Math.abs(a - b) / b;
const K = 1.380649e-23;
const T = 300;

const amp = (rp: number): Netlist => ({
  nodeCount: 4,
  elements: [
    { kind: 'resistor', id: 'rp', a: 1, b: 0, ohms: rp },
    { kind: 'resistor', id: 'rg', a: 2, b: 0, ohms: 1e3 },
    { kind: 'resistor', id: 'rf', a: 3, b: 2, ohms: 1e6 },
    { kind: 'opamp', id: 'u', plus: 1, minus: 2, out: 3 },
  ],
});

describe('熱雑音(T139)', () => {
  it('抵抗 1 つ: 実効値が √(4kTR/(2dt))', () => {
    const net: Netlist = { nodeCount: 2, elements: [{ kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1e4 }] };
    const dt = 2e-4;
    const sim = simulate(net, { duration: 2, dt, thermalNoise: { seed: 1 } });
    const theory = Math.sqrt((4 * K * T * 1e4) / (2 * dt));
    expect(rel(rms(sim.voltages[1]), theory)).toBeLessThan(0.03);
    expect(rms(sim.voltages[1]) * 1e6).toBeCloseTo(0.64, 1);
  });

  it.each([
    [2, 2e-4, 6.4e-6, 6.351e-3],
    [0.1, 1e-5, 28.63e-6, 28.4e-3],
    [0.01, 1e-6, 90.54e-6, 89.81e-3],
  ])('非反転増幅 %s s / dt %s', (duration, dt, vin, vout) => {
    const sim = simulate(amp(1e6), { duration, dt, thermalNoise: { seed: 1 } });
    expect(rel(rms(sim.voltages[1]), vin)).toBeLessThan(0.03);
    expect(rel(rms(sim.voltages[3]), vout)).toBeLessThan(0.03);
    expect(sim.warnings).toEqual([]);
  });

  it('熱雑音なしなら出力は 0', () => {
    const sim = simulate(amp(1e6), { duration: 0.1, dt: 1e-5 });
    expect(rms(sim.voltages[3])).toBe(0);
  });

  it('同じ seed なら同じ・違う seed なら違う', () => {
    const run = (seed: number) => simulate(amp(1e6), { duration: 0.01, dt: 1e-5, thermalNoise: { seed } }).voltages[3];
    expect(Array.from(run(1))).toEqual(Array.from(run(1)));
    expect(Array.from(run(2))).not.toEqual(Array.from(run(1)));
  });

  it('設定と面', () => {
    const base = { durationS: 2, cols: 15, rows: 13 };
    expect(parseLabSettings({ ...base, noise: true })?.noise).toBe(true);
    expect(parseLabSettings({ ...base, noise: false })).toBeUndefined();
    expect('noise' in (parseLabSettings(base) ?? {})).toBe(false);
    expect(labStageFor({ ...base, noise: true }).thermalNoise).toBe(true);
    expect(labStageFor(base).thermalNoise).toBeUndefined();
  });
});
