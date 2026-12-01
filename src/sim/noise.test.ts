import { describe, expect, it } from 'vitest';
import { bandNoise, mix32, noiseGauss } from './noise';

describe('noiseGauss', () => {
  it('試作と同じ値', () => {
    const s = mix32(1);
    expect(noiseGauss(s, 0)).toBeCloseTo(-1.829319, 5);
    expect(noiseGauss(s, 1)).toBeCloseTo(-1.067156, 5);
    expect(noiseGauss(s, 2)).toBeCloseTo(1.230293, 5);
  });
  it('正規分布に近い(平均 0・実効値 1・|g| ≤ 3 が約 99.7%)', () => {
    const s = mix32(1);
    let sum = 0;
    let sq = 0;
    let inside = 0;
    const n = 100000;
    for (let k = 0; k < n; k++) {
      const g = noiseGauss(s, k);
      sum += g;
      sq += g * g;
      if (Math.abs(g) <= 3) inside++;
    }
    expect(Math.abs(sum / n)).toBeLessThan(0.02);
    expect(Math.sqrt(sq / n)).toBeGreaterThan(0.98);
    expect(Math.sqrt(sq / n)).toBeLessThan(1.02);
    expect(inside / n).toBeGreaterThan(0.996);
    expect(inside / n).toBeLessThan(0.999);
  });
});

describe('bandNoise', () => {
  it('試作と同じ値', () => {
    const ts = [0, 1e-4, 2.5e-4, 0.0123];
    const want = [-3.734081, -3.111778, -2.178324, 0.300165];
    ts.forEach((t, i) => expect(bandNoise(1, 5, 1000, t)).toBeCloseTo(want[i], 5));
  });
  it.each([
    [5, 1000, 1 / 40000, 8000],
    [9, 10, 1 / 400, 8000],
  ])('実効値は A/3(A %d, hz %d)で、|x| > A はほとんどない', (a, hz, dt, n) => {
    let sq = 0;
    let over = 0;
    for (let i = 0; i < n; i++) {
      const x = bandNoise(7, a, hz, i * dt);
      sq += x * x;
      if (Math.abs(x) > a) over++;
    }
    const rms = Math.sqrt(sq / n);
    expect(Math.abs(rms - a / 3) / (a / 3)).toBeLessThan(0.03);
    expect(over / n).toBeLessThan(0.01);
  });
  it('同じ引数なら同じ値。点の上では点の値 × (A/3)·√1.5', () => {
    expect(bandNoise(3, 5, 100, 0.0123)).toBe(bandNoise(3, 5, 100, 0.0123));
    const t = 5 / (4 * 100);
    expect(bandNoise(3, 6, 100, t)).toBeCloseTo(noiseGauss(mix32(3), 5) * 2 * Math.sqrt(1.5), 9);
  });
});
