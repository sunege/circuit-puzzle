import { describe, expect, it } from 'vitest';
import type { Netlist } from '../sim/types';
import { simulate } from '../sim/transient';
import { definedNodes, potentialFraction, potentialRange } from './potential';

describe('電位', () => {
  it('電池 9 V と抵抗 2 本の分圧: すべて定まり、中点は 0.5', () => {
    const netlist: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'battery', id: 'b', pos: 1, neg: 0, volts: 9 },
        { kind: 'resistor', id: 'r1', a: 1, b: 2, ohms: 1000 },
        { kind: 'resistor', id: 'r2', a: 2, b: 0, ohms: 1000 },
      ],
    };
    expect(definedNodes(netlist, 0)).toEqual([true, true, true]);
    const sim = simulate(netlist, { duration: 0.01 });
    const range = potentialRange(sim);
    expect(range.lo).toBe(0);
    expect(range.hi).toBeCloseTo(9, 0);
    const mid = sim.voltages[2][sim.voltages[2].length - 1];
    expect(potentialFraction(mid, range)).toBeCloseTo(0.5, 1);
  });

  it('開いたスイッチの先の節点は不定、閉じたあとは定まる', () => {
    const netlist: Netlist = {
      nodeCount: 3,
      elements: [
        { kind: 'switch', id: 's', a: 0, b: 1, events: [{ t: 0.5, closed: true }] },
        { kind: 'resistor', id: 'r', a: 1, b: 2, ohms: 100 },
      ],
    };
    expect(definedNodes(netlist, 0.2)).toEqual([true, false, false]);
    expect(definedNodes(netlist, 0.5)).toEqual([true, true, true]);
    expect(definedNodes(netlist, 0.7)).toEqual([true, true, true]);
  });

  it('切替スイッチの選ばれていない側の先は、その間だけ不定', () => {
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'spdt', id: 'x', common: 0, a: 1, b: 2, events: [{ t: 1, to: 'b' }] },
        { kind: 'resistor', id: 'r1', a: 1, b: 3, ohms: 100 },
      ],
    };
    expect(definedNodes(netlist, 0.5)).toEqual([true, true, false, true]);
    expect(definedNodes(netlist, 1.5)).toEqual([true, false, true, false]);
  });

  it('オペアンプの + だけにつながる節点は不定、out は定まる', () => {
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'opamp', id: 'o', plus: 1, minus: 2, out: 3 },
        { kind: 'resistor', id: 'r', a: 2, b: 3, ohms: 100 },
      ],
    };
    expect(definedNodes(netlist, 0)).toEqual([true, false, true, true]);
  });

  it('全部 0 V なら potentialFraction は 0', () => {
    const range = potentialRange({ voltages: [new Float64Array(5)] });
    expect(range).toEqual({ lo: 0, hi: 0 });
    expect(potentialFraction(0, range)).toBe(0);
  });

  it('FET(T101): ドレイン–ソースはつながり、ゲートは FET を通しては定まらない', () => {
    const netlist: Netlist = {
      nodeCount: 4,
      elements: [
        { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 100 },
        { kind: 'nmos', id: 'm', gate: 3, drain: 2, source: 1 },
      ],
    };
    expect(definedNodes(netlist, 0)).toEqual([true, true, true, false]);
  });
});

describe('トランスのある回路の色の幅', () => {
  const volts = (a: number[]): { voltages: Float64Array[] } => ({ voltages: a.map((x) => Float64Array.from([x, -x])) });
  const tr: Netlist = {
    nodeCount: 4,
    elements: [
      { kind: 'resistor', id: 'rp', a: 1, b: 0, ohms: 100 },
      { kind: 'transformer', id: 't', p1: 1, p2: 0, s1: 2, s2: 0, ratio: 10 },
      { kind: 'resistor', id: 'r', a: 2, b: 3, ohms: 100 },
      { kind: 'resistor', id: 'r2', a: 3, b: 0, ohms: 100 },
    ],
  };
  it('トランスがなければ全節点', () => {
    const r = potentialRange(volts([0, 141, 14, 7]));
    expect(r.hi).toBeCloseTo(141);
    expect(r.clamped).toBeUndefined();
  });
  it('一次を除いて二次側の値になる', () => {
    const r = potentialRange(volts([0, 141, 14, 7]), tr);
    expect(r.hi).toBeCloseTo(14);
    expect(r.lo).toBeCloseTo(-14);
    expect(r.clamped).toBe(true);
  });
  it('二次側に何もなければ全節点に戻る', () => {
    const r = potentialRange(volts([0, 141, 0, 0]), tr);
    expect(r.hi).toBeCloseTo(141);
    expect(r.clamped).toBeUndefined();
  });
});
