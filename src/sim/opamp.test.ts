import { describe, expect, it } from 'vitest';
import { opampModel } from './devices';
import { simulate } from './transient';
import type { ElementSpec, Netlist, SimResult } from './types';

/** 時刻 [t0, t1] の node の電圧の最大・最小 */
function range(r: SimResult, node: number, t0: number, t1 = Infinity): { max: number; min: number } {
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

/** 時刻 [t0, t1] で level を下から上へ横切った時刻(直線補間) */
function risingCrossings(r: SimResult, node: number, level: number, t0: number, t1 = Infinity): number[] {
  const v = r.voltages[node];
  const out: number[] = [];
  for (let n = 1; n < r.times.length; n++) {
    if (r.times[n - 1] < t0 || r.times[n] > t1) continue;
    if (v[n - 1] < level && v[n] >= level) {
      const f = (level - v[n - 1]) / (v[n] - v[n - 1]);
      out.push(r.times[n - 1] + f * (r.times[n] - r.times[n - 1]));
    }
  }
  return out;
}

/** 横切った時刻の間隔の平均 */
function meanPeriod(crossings: number[]): number {
  expect(crossings.length).toBeGreaterThanOrEqual(3);
  return (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
}

const last = (a: Float64Array): number => a[a.length - 1];
const R = (id: string, a: number, b: number, ohms: number): ElementSpec => ({ kind: 'resistor', id, a, b, ohms });
const C = (id: string, a: number, b: number, farads: number): ElementSpec => ({ kind: 'capacitor', id, a, b, farads });
const U = (id: string, plus: number, minus: number, out: number): ElementSpec => ({ kind: 'opamp', id, plus, minus, out });

describe('オペアンプの増幅', () => {
  it('非反転増幅(利得 3): 1 V・5 Hz の正弦波で out が ±3.00 V', () => {
    // 節点 1 = 入力(+)、2 = −、3 = out
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'acSource', id: 'Vin', pos: 1, neg: 0, amplitude: 1, hz: 5 },
        U('U1', 1, 2, 3),
        R('Rf', 3, 2, 2000),
        R('Rg', 2, 0, 1000),
      ],
    };
    const r = simulate(netlist, { duration: 1 });
    const { max, min } = range(r, 3, 0.2);
    expect(max).toBeCloseTo(3, 2);
    expect(min).toBeCloseTo(-3, 2);
    expect(r.warnings).toEqual([]);
  });

  it('飽和: 利得 10 の増幅に 1 V を入れると出力は 9 V で頭打ち', () => {
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'Vin', pos: 1, neg: 0, volts: 1 },
        U('U1', 1, 2, 3),
        R('Rf', 3, 2, 9000),
        R('Rg', 2, 0, 1000),
      ],
    };
    const r = simulate(netlist, { duration: 0.05 });
    expect(last(r.voltages[3])).toBeCloseTo(9, 2);
    expect(range(r, 3, 0).max).toBeLessThanOrEqual(9 + 1e-9);
    expect(r.warnings).toEqual([]);
  });

  it('利得 10 でも 0.5 V なら 5 V(線形)', () => {
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'Vin', pos: 1, neg: 0, volts: 0.5 },
        U('U1', 1, 2, 3),
        R('Rf', 3, 2, 9000),
        R('Rg', 2, 0, 1000),
      ],
    };
    const r = simulate(netlist, { duration: 0.05 });
    expect(last(r.voltages[3])).toBeCloseTo(5, 3);
    expect(r.warnings).toEqual([]);
  });
});

describe('オペアンプの発振', () => {
  it('弛張発振: out が ±9.00 V、周期 0.220 s 前後(2RC·ln3)', () => {
    // 節点 1 = out、2 = +、3 = −
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        U('U1', 2, 3, 1),
        R('R1', 1, 2, 10_000),
        R('R2', 2, 0, 10_000),
        R('Rt', 1, 3, 10_000),
        C('Ct', 3, 0, 10e-6),
      ],
    };
    const r = simulate(netlist, { duration: 2 });
    const { max, min } = range(r, 1, 0.5, 2);
    expect(max).toBeCloseTo(9, 2);
    expect(min).toBeCloseTo(-9, 2);
    const period = meanPeriod(risingCrossings(r, 1, 0, 0.5, 2));
    expect(Math.abs(period - 2 * 0.1 * Math.log(3)) / 0.22).toBeLessThan(0.03);
    expect(r.warnings).toEqual([]);
  });

  it('方形波・三角波の発振器: ±9 V の方形波と ±4.5 V の三角波、周期 0.200 s 前後', () => {
    // A1: + = 1、out = 2(− は GND)。A2: − = 3、out = 4(+ は GND)
    const netlist: Netlist = {
      nodeCount: 5,
      elements: [
        U('A1', 1, 0, 2),
        U('A2', 0, 3, 4),
        R('Rin', 4, 1, 10_000),
        R('Rfb', 2, 1, 20_000),
        R('Ri', 2, 3, 10_000),
        C('Ci', 3, 4, 10e-6),
      ],
    };
    const r = simulate(netlist, { duration: 3 });
    const sq = range(r, 2, 1, 3);
    expect(sq.max).toBeCloseTo(9, 2);
    expect(sq.min).toBeCloseTo(-9, 2);
    const tri = range(r, 4, 1, 3);
    expect(tri.max).toBeCloseTo(4.5, 1);
    expect(tri.min).toBeCloseTo(-4.5, 1);
    const period = meanPeriod(risingCrossings(r, 2, 0, 1, 3));
    expect(Math.abs(period - 0.2) / 0.2).toBeLessThan(0.03);
    expect(r.warnings).toEqual([]);
  });
});

describe('opampModel の切り替え', () => {
  const el = { kind: 'opamp', id: 'U', plus: 1, minus: 2, out: 3 } as const;
  const volts = (plus: number, minus: number, out: number) => (node: number): number =>
    [0, plus, minus, out][node];

  it('初期は上', () => {
    expect(opampModel.initial).toBe('high');
    expect(opampModel.flip).toBe('all');
  });

  it('線形: 出力が ±9 V を超えたら飽和へ', () => {
    expect(opampModel.next(el, 'linear', volts(0, 0, 9.5), ['linear'])).toBe('high');
    expect(opampModel.next(el, 'linear', volts(0, 0, -9.5), ['linear'])).toBe('low');
    expect(opampModel.next(el, 'linear', volts(0, 0, 3), ['linear'])).toBe('linear');
  });

  it('上・下: A·(v₊ − v₋) で決める', () => {
    expect(opampModel.next(el, 'high', volts(1, 0, 9), ['high'])).toBe('high');
    expect(opampModel.next(el, 'high', volts(0, 1, 9), ['high'])).toBe('low');
    expect(opampModel.next(el, 'high', volts(0, 1e-5, 9), ['high'])).toBe('linear');
    expect(opampModel.next(el, 'low', volts(1, 0, -9), ['low'])).toBe('high');
  });

  it('同じ飽和の状態に 2 回目に入るなら線形', () => {
    expect(opampModel.next(el, 'low', volts(1, 0, -9), ['high', 'low'])).toBe('linear');
    expect(opampModel.next(el, 'linear', volts(0, 0, 9.5), ['high', 'linear'])).toBe('linear');
  });

  it('収束するとき、線形のまま ±10 V を超えていれば飽和へ戻す(T309)', () => {
    expect(opampModel.settle?.(el, 'linear', volts(0, 0, -11900))).toBe('low');
    expect(opampModel.settle?.(el, 'linear', volts(0, 0, 11900))).toBe('high');
    expect(opampModel.settle?.(el, 'linear', volts(0, 0, 9.5))).toBe('linear');
    expect(opampModel.settle?.(el, 'high', volts(0, 0, 9))).toBe('high');
  });
});
