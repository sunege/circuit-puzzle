import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

/** 時刻 [t0, t1] の node の電圧の最大・最小 */
function range(r: SimResult, node: number, t0 = 0, t1 = Infinity): { max: number; min: number } {
  let max = -Infinity;
  let min = Infinity;
  for (let n = 0; n < r.times.length; n++) {
    const t = r.times[n];
    if (t < t0 - 1e-9 || t > t1 + 1e-9) continue;
    max = Math.max(max, r.voltages[node][n]);
    min = Math.min(min, r.voltages[node][n]);
  }
  return { max, min };
}

/** level を下から上へ横切った時刻(直線補間) */
function risingCrossings(r: SimResult, node: number, level: number): number[] {
  const v = r.voltages[node];
  const out: number[] = [];
  for (let n = 1; n < r.times.length; n++) {
    if (v[n - 1] < level && v[n] >= level) {
      const f = (level - v[n - 1]) / (v[n] - v[n - 1]);
      out.push(r.times[n - 1] + f * (r.times[n] - r.times[n - 1]));
    }
  }
  return out;
}

const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const C = (id: string, a: number, b: number, farads: number): ElementSpec => ({ kind: 'capacitor', id, a, b, farads });

/**
 * NPN(Q1)と PNP(Q2)の正帰還の回路。節点: 1 = +3 V、2 = Q1 のベース、3 = Q2 のベース、4 = OUT(Q2 のコレクタ)、
 * 5 = Q1 のコレクタ、6 = LED のアノード。
 * loaded が true なら Q1 のコレクタに 10 kΩ・LED に 100 Ω・OUT に 1 kΩ をつなぐ((a)(c))。false なら直結((b))。
 */
function circuit(ohms: number, farads: number, loaded: boolean): Netlist {
  const q1c = loaded ? 5 : 3;
  const led = loaded ? 6 : 4;
  const elements: ElementSpec[] = [
    { kind: 'battery', id: 'V', pos: 1, neg: 0, volts: 3 },
    R('R', 1, 2, ohms),
    C('C', 2, 4, farads),
    { kind: 'npn', id: 'Q1', base: 2, collector: q1c, emitter: 0 },
    { kind: 'pnp', id: 'Q2', base: 3, collector: 4, emitter: 1 },
    { kind: 'led', id: 'D', anode: led, cathode: 0 },
  ];
  if (loaded) elements.push(R('Rc', 5, 3, 10_000), R('Rl', 4, 6, 100), R('Ro', 4, 0, 1000));
  return { nodeCount: loaded ? 7 : 5, elements };
}

describe('NPN と PNP の正帰還(弛張発振)', () => {
  const period = (xs: number[]): number => (xs[xs.length - 1] - xs[0]) / (xs.length - 1);

  it('(a) 発振する: 警告なし、OUT は約 0〜2.8 V、周期 79.7 ms', () => {
    const net = circuit(10e6, 10e-9, true);
    const r = simulate(net, { duration: 0.6, dt: 2e-5 });
    expect(r.warnings).toEqual([]);
    const out = range(r, 4);
    expect(out.min).toBeCloseTo(0.0, 1);
    expect(out.max).toBeCloseTo(2.8, 1);
    const xs = risingCrossings(r, 4, 1.5);
    expect(xs.length).toBe(8);
    expect(Math.abs(xs[0] - 0.0266)).toBeLessThan(0.0005);
    expect(period(xs)).toBeCloseTo(0.0797, 3);

    // 刻みを粗くしても警告はなく、周期はほぼ同じ
    const coarse = simulate(net, { duration: 0.6, dt: 1e-4 });
    expect(coarse.warnings).toEqual([]);
    const p2 = period(risingCrossings(coarse, 4, 1.5));
    expect(Math.abs(p2 - period(xs)) / period(xs)).toBeLessThan(0.02);
  });

  it('(b) 報告の回路そのまま: 警告なし、OUT は 2.55〜2.72 V、LED の電流は 0 以上で最大約 72.1 mA', () => {
    const r = simulate(circuit(200e3, 10e-6, false), { duration: 0.6, dt: 2e-5 });
    expect(r.warnings).toEqual([]);
    expect(r.voltages[4][0]).toBeCloseTo(2.551, 2);
    const out = range(r, 4);
    expect(out.min).toBeGreaterThanOrEqual(2.55 - 0.005);
    expect(out.max).toBeLessThanOrEqual(2.72 + 0.005);
    const i = r.currents['D'];
    expect(Math.min(...i)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...i)).toBeCloseTo(0.0721, 3);
  });

  it('(c) 点いたままになる: 25.9 ms に 1 回だけ 1.5 V を上へ横切り、あとは上のまま', () => {
    const r = simulate(circuit(100e3, 1e-6, true), { duration: 1, dt: 2e-5 });
    expect(r.warnings).toEqual([]);
    const xs = risingCrossings(r, 4, 1.5);
    expect(xs.length).toBe(1);
    expect(Math.abs(xs[0] - 0.0259)).toBeLessThan(0.0005);
    expect(range(r, 4, xs[0] + 1e-3).min).toBeGreaterThan(1.5);
  });
});
