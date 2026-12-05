import { describe, expect, it } from 'vitest';
import { envelopeBins } from '../judge/envelope';
import { simulate } from './transient';
import type { ElementSpec } from './types';

const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const bat = (id: string, pos: number, volts: number): ElementSpec => ({ kind: 'battery', id, pos, neg: 0, volts });
const del = (inp: number, out: number, seconds: number): ElementSpec => ({ kind: 'delay', id: 'd', inp, out, seconds });

/** 相対 ±0.1%(1e-3 未満の値は ±1e-6) */
const near = (actual: number, expected: number, rel = 1e-3): void => {
  const tol = Math.abs(expected) < 1e-3 ? 1e-6 : Math.abs(expected) * rel;
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
};

describe('遅延の IC', () => {
  it('直流: 10 ms 遅れて出る', () => {
    const r = simulate({ nodeCount: 3, elements: [bat('b', 1, 5), del(1, 2, 0.01), R('rl', 2, 0, 1000)] }, { duration: 0.02, dt: 1e-3 });
    for (let n = 0; n < 10; n++) near(r.voltages[2][n], 0);
    for (let n = 10; n <= 20; n++) near(r.voltages[2][n], 4.995);
    near(r.currents['d:out'][10], 0.004995);
    expect(r.warnings).toEqual([]);
  });

  it('丸め: 2.6 ms は刻み 1 ms で 3 ステップ', () => {
    const r = simulate({ nodeCount: 3, elements: [bat('b', 1, 5), del(1, 2, 0.0026)] }, { duration: 0.006, dt: 1e-3 });
    for (let n = 0; n <= 2; n++) near(r.voltages[2][n], 0);
    for (let n = 3; n <= 6; n++) near(r.voltages[2][n], 5);
  });

  it('上限: ±9 V で切れる', () => {
    const src: ElementSpec = { kind: 'acSource', id: 's', pos: 1, neg: 0, amplitude: 20, hz: 50 };
    const r = simulate({ nodeCount: 3, elements: [src, del(1, 2, 0.005)] }, { duration: 0.04, dt: 1e-4 });
    const out = r.voltages[2];
    near(Math.max(...out), 9);
    near(Math.min(...out), -9);
    near(out[49], 0);
    near(out[51], 0.6282);
    near(out[60], 6.1803);
  });

  it('くり返すエコー: 包絡線', () => {
    const src: ElementSpec = { kind: 'acSource', id: 's', pos: 1, neg: 0, amplitude: 1, hz: 440, wave: 'pluck' };
    const r = simulate(
      { nodeCount: 4, elements: [src, R('r1', 1, 3, 1e4), del(3, 2, 0.2), R('r2', 2, 3, 1e4)] },
      { duration: 1.2, dt: 4e-5 },
    );
    expect(r.times.length).toBe(30001);
    const hi = envelopeBins(r.times, r.voltages[3], 1.2, 200).hi;
    const want: [number, number][] = [[0, 0.8089], [1, 0.7205], [10, 0.3279], [33, 0.4533], [34, 0.4241], [40, 0.2503], [67, 0.2243], [100, 0.1163], [167, 0.0282]];
    for (const [i, e] of want) near(hi[i], e, 5e-3);
    expect(r.warnings).toEqual([]);
  });
});
