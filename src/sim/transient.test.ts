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
});

describe('simulate(過渡)', () => {
  const at = (r: ReturnType<typeof simulate>, node: number, t: number): number => r.voltages[node][Math.round(t / 1e-3)];

  it('RC 充電: t = 1.5 s で 5(1 − e⁻¹)、t = 0.4 s ではほぼ 0', () => {
    const net: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
        { kind: 'switch', id: 'S', a: 1, b: 2, events: [{ t: 0.5, closed: true }] },
        { kind: 'resistor', id: 'R', a: 2, b: 3, ohms: 10_000 },
        { kind: 'capacitor', id: 'C', a: 3, b: 0, farads: 100e-6 },
      ],
    };
    const r = simulate(net, { duration: 3 });
    expect(at(r, 3, 0.4)).toBeLessThan(0.01);
    expect(rel(at(r, 3, 1.5), 5 * (1 - Math.exp(-1)))).toBeLessThan(0.01);
    expect(r.short).toBeNull();
  });

  const rcSwitch: Netlist = {
    nodeCount: 4,
    elements: [
      { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
      { kind: 'spdt', id: 'W', common: 2, a: 1, b: 0, events: [{ t: 2, to: 'b' }] },
      { kind: 'resistor', id: 'R', a: 2, b: 3, ohms: 10_000 },
      { kind: 'capacitor', id: 'C', a: 3, b: 0, farads: 100e-6 },
    ],
  };

  it('RC 充放電: t = 2 s で 4.323 V、t = 3 s で 1.590 V', () => {
    const r = simulate(rcSwitch, { duration: 5 });
    expect(rel(at(r, 3, 2.0), 4.323)).toBeLessThan(0.01);
    expect(rel(at(r, 3, 3.0), 1.59)).toBeLessThan(0.01);
    expect(r.short).toBeNull();
  });

  it('階段: 9 V → スイッチ(1 s)→ 20 kΩ → OUT → 10 kΩ → 接地', () => {
    const net: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'switch', id: 'S', a: 1, b: 2, events: [{ t: 1, closed: true }] },
        { kind: 'resistor', id: 'R1', a: 2, b: 3, ohms: 20_000 },
        { kind: 'resistor', id: 'R2', a: 3, b: 0, ohms: 10_000 },
      ],
    };
    const r = simulate(net, { duration: 2 });
    expect(at(r, 3, 0.5)).toBeLessThan(0.01);
    expect(rel(at(r, 3, 1.5), 3)).toBeLessThan(0.005);
    expect(r.short).toBeNull();
  });

  it('スイッチのイベントは tₙ + 1e-9 以下を適用し、時刻順でなくてもよい', () => {
    const net: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
        {
          kind: 'switch',
          id: 'S',
          a: 1,
          b: 2,
          events: [
            { t: 0.02, closed: false },
            { t: 0.01, closed: true },
          ],
        },
        { kind: 'resistor', id: 'R', a: 2, b: 0, ohms: 1000 },
      ],
    };
    const r = simulate(net, { duration: 0.03 });
    expect(r.voltages[2][9]).toBeLessThan(0.01); // 開(初期)
    expect(r.voltages[2][10]).toBeGreaterThan(4.9); // t = 0.01 で閉
    expect(r.voltages[2][19]).toBeGreaterThan(4.9);
    expect(r.voltages[2][20]).toBeLessThan(0.01); // t = 0.02 で開
  });

  it('交流: 5 V・10 Hz、1 kΩ。t = 0.025 s で +5 V、0.075 s で −5 V', () => {
    const net: Netlist = {
      nodeCount: 2,
      elements: [
        { kind: 'acSource', id: 'AC', pos: 1, neg: 0, amplitude: 5, hz: 10 },
        { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 1000 },
      ],
    };
    const r = simulate(net, { duration: 0.1 });
    expect(rel(at(r, 1, 0.025), 5)).toBeLessThan(0.01);
    expect(rel(at(r, 1, 0.075), -5)).toBeLessThan(0.01);
    expect(r.currents['AC'][25]).toBeGreaterThan(0);
    expect(r.short).toBeNull();
  });

  it('ショート: 9 V の両端を 1 mΩ でつなぐと t = 0 で記録され、計算は続く', () => {
    const net: Netlist = {
      nodeCount: 2,
      elements: [
        { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 1e-3 },
      ],
    };
    const r = simulate(net, { duration: 0.01 });
    expect(r.short).not.toBeNull();
    expect(r.short?.t).toBe(0);
    expect(r.short?.elementId).toBe('B');
    expect(rel(r.short?.amps ?? 0, 9 / 0.101)).toBeLessThan(0.01);
    expect(r.times.length).toBe(11);
  });

  it('性能: RC 充放電を 5 秒(5001 ステップ)解くのが 200 ms 未満', () => {
    simulate(rcSwitch, { duration: 0.1 }); // ウォームアップ
    const t0 = performance.now();
    const r = simulate(rcSwitch, { duration: 5 });
    const elapsed = performance.now() - t0;
    expect(r.times.length).toBe(5001);
    expect(elapsed).toBeLessThan(200);
  });
});

describe('simulate の recordFromS(T129)', () => {
  const net: Netlist = {
    nodeCount: 3,
    elements: [
      { kind: 'acSource', id: 'AC', pos: 1, neg: 0, amplitude: 1, hz: 159 },
      { kind: 'resistor', id: 'R', a: 1, b: 2, ohms: 1000 },
      { kind: 'capacitor', id: 'C', a: 2, b: 0, farads: 1e-6 },
    ],
  };
  it('記録は t ≥ recordFromS − dt/2 のステップだけで、値は全部記録したときの後半と一致する', () => {
    const full = simulate(net, { duration: 0.1, dt: 1e-5 });
    const part = simulate(net, { duration: 0.1, dt: 1e-5, recordFromS: 0.05 });
    expect(part.times[0]).toBeCloseTo(0.05, 12);
    expect(part.times.length).toBe(5001);
    const off = full.times.length - part.times.length;
    for (let i = 0; i < part.times.length; i += 97) {
      expect(part.times[i]).toBeCloseTo(full.times[off + i], 12);
      expect(part.voltages[2][i]).toBeCloseTo(full.voltages[2][off + i], 12);
      expect(part.currents.C[i]).toBeCloseTo(full.currents.C[off + i], 12);
      expect(part.currents.AC[i]).toBeCloseTo(full.currents.AC[off + i], 12);
    }
    expect(part.voltages[2].length).toBe(5001);
    expect(part.short).toEqual(full.short);
  });
  it('省略したときは全部', () => {
    expect(simulate(net, { duration: 0.01, dt: 1e-4 }).times.length).toBe(101);
  });
});
