import { describe, expect, it } from 'vitest';
import { xyAxes, xyPath } from './xyPath';

describe('xyPath', () => {
  it('正弦波とその 90° ずれで点が円になる', () => {
    const n = 400;
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = Math.sin((2 * Math.PI * 3 * i) / (n - 1));
      y[i] = Math.cos((2 * Math.PI * 3 * i) / (n - 1));
    }
    const { points } = xyPath(x, y);
    expect(points).toHaveLength(n);
    for (const [px, py] of points) expect(Math.abs(px * px + py * py - 1)).toBeLessThan(0.05);
  });

  it('maxPoints を超えると等間隔に間引き、端は残す', () => {
    const n = 5001;
    const x = Float64Array.from({ length: n }, (_, i) => i);
    const y = Float64Array.from({ length: n }, (_, i) => -i);
    const { points } = xyPath(x, y, 1000);
    expect(points).toHaveLength(1000);
    expect(points[0]).toEqual([0, -0]);
    expect(points[999][0]).toBe(5000);
    expect(xyPath(x, y).points).toHaveLength(1000);
    expect(xyPath(x.subarray(0, 10), y.subarray(0, 10)).points).toHaveLength(10);
  });

  it('範囲に余白を足し、幅 0 なら ±0.5', () => {
    const flat = xyPath(Float64Array.from([2, 2, 2]), Float64Array.from([0, 1, 2]));
    expect(flat.xRange[0]).toBeCloseTo(1.5);
    expect(flat.xRange[1]).toBeCloseTo(2.5);
    expect(flat.yRange[0]).toBeCloseTo(-0.1);
    expect(flat.yRange[1]).toBeCloseTo(2.1);
  });
});

describe('xyAxes(T294)', () => {
  const V = { kind: 'voltage' };
  const I = { kind: 'current' };
  it('電圧 2 つ → 電圧・電圧(今までどおり。倍率 1)', () => {
    expect(xyAxes([V, V, V])).toEqual({ x: { probe: 0, unit: 'V', k: 1 }, y: { probe: 1, unit: 'V', k: 1 } });
    expect(xyAxes([V, V, I])?.y).toEqual({ probe: 1, unit: 'V', k: 1 });
  });
  it('電圧 1 つ + 電流 1 つ → 電圧・電流(mA。×1000)', () => {
    expect(xyAxes([V, I])).toEqual({ x: { probe: 0, unit: 'V', k: 1 }, y: { probe: 1, unit: 'mA', k: 1000 } });
    expect(xyAxes([V, I, I])?.y.probe).toBe(1); // 1 つ目の電流計
  });
  it('電圧 0 + 電流 2、電圧 1 つだけ、何もなし → null', () => {
    expect(xyAxes([I, I])).toBeNull();
    expect(xyAxes([V])).toBeNull();
    expect(xyAxes([])).toBeNull();
  });
});
