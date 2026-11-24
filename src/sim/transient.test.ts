import { describe, expect, it } from 'vitest';
import { readProbe } from './probe';
import { simulate } from './transient';
import type { Netlist } from './types';

const rel = (actual: number, expected: number): number => Math.abs(actual - expected) / Math.abs(expected);

describe('simulate(直流)', () => {
  it('分圧: 9 V、20 kΩ(上)と 10 kΩ(下)→ 3 V', () => {
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'R1', a: 1, b: 2, ohms: 20_000 },
        { kind: 'resistor', id: 'R2', a: 2, b: 0, ohms: 10_000 },
      ],
    };
    const r = simulate(net, { duration: 0.01 });
    const v = readProbe(r, { kind: 'voltage', node: 2 });
    expect(rel(v[0], 3)).toBeLessThan(1e-3);
    expect(rel(v[v.length - 1], 3)).toBeLessThan(1e-3);
    expect(r.voltages[0].every((x) => x === 0)).toBe(true);
  });

  it('並列: 1.8 kΩ を 2 本並列 → 電流計 → 接地で 10 mA', () => {
    const net: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'R1', a: 1, b: 2, ohms: 1800 },
        { kind: 'resistor', id: 'R2', a: 1, b: 2, ohms: 1800 },
        { kind: 'ammeter', id: 'A', a: 2, b: 0 },
      ],
    };
    const r = simulate(net, { duration: 0.01 });
    const ia = readProbe(r, { kind: 'current', elementId: 'A' });
    const ib = readProbe(r, { kind: 'current', elementId: 'B' });
    expect(rel(ia[0], 0.01)).toBeLessThan(1e-3);
    expect(rel(ib[0], 0.01)).toBeLessThan(1e-3);
    expect(ib[0]).toBeGreaterThan(0);
  });

  it('多段分圧: 9 V、2 kΩ・1 kΩ・3 kΩ の直列 → 6.0 V と 4.5 V', () => {
    const net: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'R1', a: 1, b: 2, ohms: 2000 },
        { kind: 'resistor', id: 'R2', a: 2, b: 3, ohms: 1000 },
        { kind: 'resistor', id: 'R3', a: 3, b: 0, ohms: 3000 },
      ],
    };
    const r = simulate(net, { duration: 0.01 });
    expect(rel(r.voltages[2][0], 6)).toBeLessThan(1e-3);
    expect(rel(r.voltages[3][0], 4.5)).toBeLessThan(1e-3);
  });

  it('片側しかつながっていない抵抗があっても NaN にならない', () => {
    const net: Netlist = {
      nodeCount: 5,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'R1', a: 1, b: 2, ohms: 1000 },
        { kind: 'resistor', id: 'R2', a: 2, b: 3, ohms: 1000 }, // 節点 3 は浮いている
      ],
    };
    const r = simulate(net, { duration: 0.01 });
    for (const series of r.voltages) for (const x of series) expect(Number.isNaN(x)).toBe(false);
    expect(rel(r.voltages[3][0], r.voltages[2][0])).toBeLessThan(1e-6);
    expect(r.voltages[4][0]).toBeCloseTo(0, 6); // どこにもつながらない節点
  });

  it('時刻とステップ数: S = round(duration/dt)', () => {
    const net: Netlist = { nodeCount: 2, elements: [{ kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 1 }] };
    const r = simulate(net, { duration: 0.5 });
    expect(r.times.length).toBe(501);
    expect(r.times[500]).toBeCloseTo(0.5, 12);
    expect(r.voltages[1].length).toBe(501);
  });

  it('範囲外の節点は Error', () => {
    const net: Netlist = { nodeCount: 2, elements: [{ kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 100 }] };
    expect(() => simulate(net, { duration: 0.01 })).toThrow();
  });

  it('未実装の素子は not implemented を投げる', () => {
    const net: Netlist = {
      nodeCount: 2,
      elements: [{ kind: 'capacitor', id: 'C', a: 1, b: 0, farads: 1e-6 }],
    };
    expect(() => simulate(net, { duration: 0.01 })).toThrow('not implemented: capacitor');
  });
});
