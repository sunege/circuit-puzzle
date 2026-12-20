import { describe, expect, it } from 'vitest';
import { CHARGE_MARKS, capacitorsOf, chargeAt, chargeMarks, chargeMax } from './charge';

const total = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

describe('chargeMarks', () => {
  it('電荷 0 では何も出さず、最大で全部出す', () => {
    expect(total(chargeMarks(0, 1))).toBe(0);
    expect(chargeMarks(1, 1)).toEqual(Array(CHARGE_MARKS).fill(1));
    expect(total(chargeMarks(1, 0))).toBe(0);
  });

  it('個数は |q| に比例し、端数は最後の 1 個の濃さになる', () => {
    const m = chargeMarks(0.5, 1);
    expect(m.slice(0, 2)).toEqual([1, 1]);
    expect(m[2]).toBeCloseTo(0.5, 9);
    expect(total(m.slice(3))).toBe(0);
    expect(chargeMarks(-0.5, 1)).toEqual(m);
  });

  it('小さい電荷でも 1 個は読める濃さで出す', () => {
    const m = chargeMarks(0.02, 1);
    expect(m[0]).toBeCloseTo(0.4, 9);
    expect(total(m.slice(1))).toBe(0);
  });
});

describe('chargeAt・chargeMax', () => {
  const caps = capacitorsOf({
    nodeCount: 3,
    elements: [
      { kind: 'capacitor', id: 'p1', a: 1, b: 0, farads: 1e-6 },
      { kind: 'capacitor', id: 'p2', a: 0, b: 2, farads: 3e-6 },
      { kind: 'resistor', id: 'p3', a: 1, b: 2, ohms: 1000 },
    ],
  });
  const sim = { voltages: [[0, 0], [0, 5], [0, 5]].map((v) => Float64Array.from(v)) };

  it('Q = C(Va − Vb)。b の電位が高ければ負', () => {
    expect([...caps.keys()]).toEqual(['p1', 'p2']);
    expect(chargeAt(caps.get('p1')!, sim, 1)).toBeCloseTo(5e-6, 12);
    expect(chargeAt(caps.get('p2')!, sim, 1)).toBeCloseTo(-15e-6, 12);
  });

  it('基準は全部のコンデンサの |Q| の最大', () => {
    expect(chargeMax(caps.values(), sim)).toBeCloseTo(15e-6, 12);
    expect(chargeMax(caps.values(), { voltages: sim.voltages.map(() => new Float64Array(2)) })).toBe(0);
  });
});
