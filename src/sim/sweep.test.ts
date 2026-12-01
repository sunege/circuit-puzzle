import { describe, expect, it } from 'vitest';
import type { Probe } from './probe';
import { responseAt, sweepFrequencies } from './sweep';
import type { Netlist } from './types';

const probe = (node: number): Probe[] => [{ kind: 'voltage', node }];
const src = (amplitude: number, hz: number): Netlist['elements'][number] => ({ kind: 'acSource', id: 'v', pos: 1, neg: 0, amplitude, hz, wave: 'sine' });

/** 信号源 → R → 節点 2 → C → GND(低域)。high なら R と C を入れ替える。 */
function rc(high: boolean, hz: number): Netlist {
  const r = { kind: 'resistor', id: 'r', a: high ? 2 : 1, b: high ? 0 : 2, ohms: 1000 } as const;
  const c = { kind: 'capacitor', id: 'c', a: high ? 1 : 2, b: high ? 2 : 0, farads: 1e-6 } as const;
  return { nodeCount: 3, elements: [src(1, hz), r, c] };
}

describe('responseAt', () => {
  it('RC 低域', () => {
    const want: [number, number, number][] = [[10, -0.03, -3.6], [159, -3.07, -44.5], [1590, -20.05, -83.4], [10000, -35.97, -87.9]];
    for (const [hz, db, ph] of want) {
      const r = responseAt(rc(false, hz), probe(2), hz, 1)[0];
      expect(Math.abs(r.db - db)).toBeLessThan(0.05);
      expect(Math.abs(r.phaseDeg - ph)).toBeLessThan(0.5);
    }
  });

  it('RC 高域', () => {
    const a = responseAt(rc(true, 159), probe(2), 159, 1)[0];
    expect(Math.abs(a.db + 3.08)).toBeLessThan(0.05);
    expect(Math.abs(a.phaseDeg - 44.6)).toBeLessThan(0.5);
    const b = responseAt(rc(true, 15.9), probe(2), 15.9, 1)[0];
    expect(Math.abs(b.db + 20.07)).toBeLessThan(0.05);
    expect(Math.abs(b.phaseDeg - 83.4)).toBeLessThan(0.5);
  });

  it('反転増幅は 20 dB・位相 ±180°', () => {
    for (const hz of [10, 100, 1000, 10000]) {
      const net: Netlist = {
        nodeCount: 4,
        elements: [
          src(0.1, hz),
          { kind: 'resistor', id: 'r1', a: 1, b: 2, ohms: 1000 },
          { kind: 'resistor', id: 'r2', a: 2, b: 3, ohms: 10000 },
          { kind: 'opamp', id: 'u', plus: 0, minus: 2, out: 3 },
        ],
      };
      const r = responseAt(net, probe(3), hz, 0.1)[0];
      expect(Math.abs(r.db - 20)).toBeLessThan(0.05);
      expect(Math.abs(Math.abs(r.phaseDeg) - 180)).toBeLessThan(0.5);
    }
  });

  it('直列 RLC', () => {
    const want: [number, number, number][] = [[503, -0.9, 0.2], [159, -19.17, 82.5], [1590, -19.15, -82.5]];
    for (const [hz, db, ph] of want) {
      const net: Netlist = {
        nodeCount: 4,
        elements: [src(1, hz), { kind: 'inductor', id: 'l', a: 1, b: 2, henries: 0.01 }, { kind: 'capacitor', id: 'c', a: 2, b: 3, farads: 1e-5 }, { kind: 'resistor', id: 'r', a: 3, b: 0, ohms: 10 }],
      };
      const r = responseAt(net, probe(3), hz, 1)[0];
      expect(Math.abs(r.db - db)).toBeLessThan(0.05);
      expect(Math.abs(r.phaseDeg - ph)).toBeLessThan(0.5);
    }
  });
});

describe('sweepFrequencies', () => {
  it('10 Hz〜10 kHz は 31 点', () => {
    const f = sweepFrequencies(10, 10000);
    expect(f).toHaveLength(31);
    expect(f[0]).toBe(10);
    expect(f[30]).toBe(10000);
    expect(f[10]).toBeCloseTo(100, 6);
  });
});
