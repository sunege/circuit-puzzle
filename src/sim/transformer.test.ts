import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec, SimResult } from './types';

const ac = (amp: number, hz: number, extra: Partial<ElementSpec> = {}): ElementSpec =>
  ({ kind: 'acSource', id: 'v', pos: 1, neg: 0, amplitude: amp, hz, wave: 'sine', offset: 0, ...extra }) as ElementSpec;
const xf = (ratio: number, s1: number, s2: number, p1 = 1): ElementSpec => ({ kind: 'transformer', id: 't', p1, p2: 0, s1, s2, ratio });
const res = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });

const near = (actual: number, expected: number): void => {
  const tol = Math.abs(expected) < 0.1 ? 0.005 : Math.abs(expected) * 0.005;
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);
};
const from = (r: SimResult, t: number): number => r.times.findIndex((x) => x >= t - 1e-9);
const range = (a: Float64Array, i0: number): { max: number; min: number; avg: number } => {
  let max = -Infinity;
  let min = Infinity;
  let sum = 0;
  for (let i = i0; i < a.length; i++) {
    max = Math.max(max, a[i]);
    min = Math.min(min, a[i]);
    sum += a[i];
  }
  return { max, min, avg: sum / (a.length - i0) };
};
const stepdown = (nodeCount: number, els: ElementSpec[], duration: number): SimResult => simulate({ nodeCount, elements: els }, { duration, dt: 1e-4 });
const base = (): ElementSpec[] => [ac(141.4, 60), xf(10, 2, 0), res('rl', 2, 0, 1000)];

describe('トランス', () => {
  it('降圧: 10:1 で 141.4 V が 14 V 前後になる', () => {
    const r = stepdown(3, base(), 0.05);
    const s = range(r.voltages[2], 0);
    near(s.max, 13.828);
    near(s.min, -14.415);
    near(r.voltages[2][42], 13.717);
    expect(r.short).toBeNull();
    expect(r.warnings).toEqual([]);
  });

  it('落ち着いたあと', () => {
    const r = stepdown(3, base(), 0.5);
    const i0 = from(r, 0.4);
    const s = range(r.voltages[2], i0);
    near(s.max, 14.082);
    near(s.min, -14.091);
    near(range(r.currents['t:p'], i0).max, 0.038);
    const is = range(r.currents['t:s'], i0);
    near(is.min, -0.014);
    near(is.max, 0.014);
  });

  it('巻数比', () => {
    const expected: [number, number][] = [[1, 9.745], [2, 4.945], [5, 1.986], [20, 0.497]];
    for (const [n, v] of expected) {
      const r = stepdown(3, [ac(10, 60), xf(n, 2, 0), res('rl', 2, 0, 10000)], 0.2);
      near(range(r.voltages[2], from(r, 0.1)).max, v);
    }
  });

  it('点の向き: s1 と s2 を入れ替えると逆向きになる', () => {
    const r = stepdown(3, [ac(10, 60), xf(1, 0, 2), res('rl', 2, 0, 10000)], 0.02);
    near(r.voltages[1][42], 9.999);
    near(r.voltages[2][42], -9.532);
  });

  it('直流は通らない', () => {
    const els: ElementSpec[] = [{ kind: 'battery', id: 'b', pos: 1, neg: 0, volts: 12 }, xf(1, 2, 0), res('rl', 2, 0, 1000)];
    const r = simulate({ nodeCount: 3, elements: els }, { duration: 2, dt: 1e-3 });
    near(r.voltages[2][100], 3.972);
    near(r.voltages[2][500], 0.103);
    near(r.voltages[2][1900], 0.0);
    near(r.currents['t:p'][1900], 0.12);
    expect(r.short).toBeNull();
  });

  it('絶縁: 二次を GND につながなくても同じ', () => {
    const r = stepdown(4, [ac(141.4, 60), xf(10, 2, 3), res('rl', 2, 3, 1000)], 0.05);
    const d = Float64Array.from(r.voltages[2], (v, i) => v - r.voltages[3][i]);
    const s = range(d, 0);
    near(s.max, 13.828);
    near(s.min, -14.415);
    expect(r.warnings).toEqual([]);
  });

  it('整流と平滑', () => {
    const els: ElementSpec[] = [
      ac(141.4, 60),
      xf(10, 2, 3),
      { kind: 'diode', id: 'd1', anode: 2, cathode: 4 },
      { kind: 'diode', id: 'd2', anode: 3, cathode: 4 },
      { kind: 'diode', id: 'd3', anode: 0, cathode: 2 },
      { kind: 'diode', id: 'd4', anode: 0, cathode: 3 },
      { kind: 'capacitor', id: 'c', a: 4, b: 0, farads: 1e-3 },
      res('rl', 4, 0, 1000),
    ];
    const r = stepdown(5, els, 0.5);
    const s = range(r.voltages[4], from(r, 0.4));
    near(s.avg, 11.358);
    near(s.max - s.min, 0.083);
    expect(r.warnings).toEqual([]);
  });

  it('変化だけが伝わる: 方形波の立ち上がりで出て、すぐ減る', () => {
    const src = ac(4.5, 2, { offset: 4.5, wave: 'square' } as Partial<ElementSpec>);
    const r = simulate({ nodeCount: 3, elements: [src, xf(1, 2, 0), res('rl', 2, 0, 1000)] }, { duration: 1, dt: 1e-3 });
    const v = r.voltages[2];
    near(v[0], 7.303);
    near(v[100], 2.979);
    near(v[250], -6.546);
    near(v[500], 6.624);
    near(v[750], -6.616);
  });

  it('切った瞬間: 流れていた電流が止まると逆向きの高い電圧が出る', () => {
    const els: ElementSpec[] = [
      { kind: 'battery', id: 'b', pos: 1, neg: 0, volts: 9 },
      { kind: 'switch', id: 'sw', a: 1, b: 2, events: [{ t: 0.1, closed: true }, { t: 0.3, closed: false }] },
      xf(1, 3, 0, 2),
      res('rl', 3, 0, 1000),
    ];
    const r = simulate({ nodeCount: 4, elements: els }, { duration: 0.5, dt: 1e-4 });
    near(r.voltages[3][1000], 6.417);
    near(r.voltages[3][3000], -74.652);
    expect(r.spark).toBeNull();
  });
});
