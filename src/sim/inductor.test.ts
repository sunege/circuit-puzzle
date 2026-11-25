import { describe, expect, it } from 'vitest';
import { simulate } from './transient';
import type { Netlist } from './types';

const rel = (actual: number, expected: number): number => Math.abs(actual - expected) / Math.abs(expected);

/** 時刻 t に最も近いステップの番号 */
const stepAt = (times: Float64Array, t: number): number => {
  let best = 0;
  for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - t) < Math.abs(times[best] - t)) best = i;
  return best;
};

describe('インダクタ', () => {
  it('RL の立ち上がり: 5 V・100 Ω・10 H で τ = 0.1 s、t = τ で最終値の 63%', () => {
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
        { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 100 },
        { kind: 'inductor', id: 'L', a: 2, b: 0, henries: 10 },
      ],
    };
    const r = simulate(net, { duration: 1 });
    const iL = r.currents.L;
    expect(iL).toBeDefined();
    expect(iL[0]).toBeCloseTo(0, 3); // 初期電流は 0 から 1 ステップぶんだけ
    const final = 5 / 100.1; // 内部抵抗 0.1 Ω を含む
    const atTau = iL[stepAt(r.times, 0.1)];
    expect(rel(atTau / final, 1 - Math.exp(-1))).toBeLessThan(0.01);
    // 5τ でほぼ最終値
    expect(rel(iL[iL.length - 1], final)).toBeLessThan(0.001);
    // 電池の電流と同じ(直列なので)
    expect(rel(r.currents.B[iL.length - 1], iL[iL.length - 1])).toBeLessThan(1e-6);
    expect(r.spark).toBeNull();
    expect(r.short).toBeNull();
  });

  it('LC の振動: 1 H・100 µF で約 15.9 Hz、1 周期の減り方が 5% 以内(dt = 1e-4)', () => {
    // 電池 5 V → L → C → 接地。C の電圧は 5 V を中心に 0〜10 V で振れる
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
        { kind: 'inductor', id: 'L', a: 1, b: 2, henries: 1 },
        { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 1e-4 },
      ],
    };
    const r = simulate(net, { duration: 0.3, dt: 1e-4 });
    const v = r.voltages[2];
    // 5 V を下から上へ横切る時刻(線形補間)
    const ups: number[] = [];
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1] - 5;
      const b = v[i] - 5;
      if (a < 0 && b >= 0) ups.push(r.times[i - 1] + (r.times[i] - r.times[i - 1]) * (-a / (b - a)));
    }
    expect(ups.length).toBeGreaterThanOrEqual(3);
    const period = (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
    const expected = 1 / (2 * Math.PI * Math.sqrt(1 * 1e-4));
    expect(rel(1 / period, expected)).toBeLessThan(0.01);

    // 1 周期目と 2 周期目の山の高さ(5 V からの振れ)
    const peak = (from: number, to: number): number => {
      let m = -Infinity;
      for (let i = 0; i < v.length; i++) if (r.times[i] >= from && r.times[i] < to) m = Math.max(m, v[i] - 5);
      return m;
    };
    const p1 = peak(ups[0], ups[1]);
    const p2 = peak(ups[1], ups[2]);
    expect(p1).toBeGreaterThan(4);
    expect(p2 / p1).toBeGreaterThan(0.95);
    expect(p2 / p1).toBeLessThan(1);
  });

  it('流れているインダクタのスイッチを切ると spark を記録する(計算は止めない)', () => {
    // 9 V → スイッチ → 1 H → 10 Ω → 接地。0.5 s で切る
    const net: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        {
          kind: 'switch',
          id: 'S',
          a: 1,
          b: 2,
          events: [
            { t: 0, closed: true },
            { t: 0.5, closed: false },
          ],
        },
        { kind: 'inductor', id: 'L', a: 2, b: 3, henries: 1 },
        { kind: 'resistor', id: 'R', a: 3, b: 0, ohms: 10 },
      ],
    };
    const r = simulate(net, { duration: 0.6, dt: 1e-4 });
    expect(r.spark).not.toBeNull();
    expect(r.spark?.t).toBeCloseTo(0.5, 6);
    expect(r.spark?.volts ?? 0).toBeGreaterThan(1000);
    expect(r.times[r.times.length - 1]).toBeCloseTo(0.6, 9);
    // 切ったあと電流はほぼ 0 になる
    expect(Math.abs(r.currents.L[r.currents.L.length - 1])).toBeLessThan(1e-3);
    expect(r.short).toBeNull();
  });

  it('電池とインダクタだけをつなぐとショートになる', () => {
    const net: Netlist = {
      nodeCount: 2,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'inductor', id: 'L', a: 1, b: 0, henries: 1 },
      ],
    };
    const r = simulate(net, { duration: 1 });
    expect(r.short).not.toBeNull();
    expect(r.short?.elementId).toBe('B');
  });
});
