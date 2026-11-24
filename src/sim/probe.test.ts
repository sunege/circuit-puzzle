import { describe, expect, it } from 'vitest';
import { readProbe, sampleUniform } from './probe';
import { simulate } from './transient';

describe('probe', () => {
  it('readProbe は電圧・電流の時系列を返し、未知の対象は Error', () => {
    const r = simulate(
      {
        nodeCount: 2,
        elements: [
          { kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 5 },
          { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 100 },
        ],
      },
      { duration: 0.01 },
    );
    expect(readProbe(r, { kind: 'voltage', node: 1 })[0]).toBeGreaterThan(4.9);
    expect(readProbe(r, { kind: 'current', elementId: 'B' }).length).toBe(11);
    expect(() => readProbe(r, { kind: 'current', elementId: 'X' })).toThrow();
    expect(() => readProbe(r, { kind: 'voltage', node: 9 })).toThrow();
  });

  it('sampleUniform は 200 点を返し、両端が最初と最後のステップの値になる', () => {
    const steps = 1000;
    const times = new Float64Array(steps + 1).map((_, i) => i * 1e-3);
    const values = new Float64Array(steps + 1).map((_, i) => i);
    const s = sampleUniform(times, values);
    expect(s.length).toBe(200);
    expect(s[0]).toBe(0);
    expect(s[199]).toBe(steps);
    expect(s[100]).toBe(Math.round((100 * steps) / 199));
  });

  it('n を指定できる', () => {
    const times = Float64Array.from([0, 1, 2, 3, 4]);
    const values = Float64Array.from([10, 11, 12, 13, 14]);
    expect(Array.from(sampleUniform(times, values, 3))).toEqual([10, 12, 14]);
  });
});
