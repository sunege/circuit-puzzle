import { describe, expect, it } from 'vitest';
import { toSoundSamples } from './soundBuffer';

function sine(freq: number, duration: number, n: number): { t: Float64Array; v: Float64Array } {
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    t[i] = (i / (n - 1)) * duration;
    v[i] = 2 + 3 * Math.sin(2 * Math.PI * freq * (t[i] as number));
  }
  return { t, v };
}

describe('toSoundSamples', () => {
  it('1 kHz の 0.02 s を 1 s に広げる', () => {
    const { t, v } = sine(1000, 0.02, 2001);
    const out = toSoundSamples(t, v, 8000);
    expect(out.length).toBe(8000);
    expect(out[0]).toBe(0);
    let max = 0;
    let sum = 0;
    let cross = 0;
    for (let i = 0; i < out.length; i++) {
      const x = out[i] as number;
      max = Math.max(max, Math.abs(x));
      sum += x;
      if (i > 0 && (out[i - 1] as number) < 0 !== x < 0) cross++;
    }
    expect(max).toBeCloseTo(0.8, 1);
    expect(Math.abs(sum / out.length)).toBeLessThan(0.02);
    expect(cross).toBeGreaterThan(1900);
    expect(cross).toBeLessThan(2100);
  });
  it('観測時間が minSeconds より長ければその長さ', () => {
    const { t, v } = sine(2, 2, 401);
    expect(toSoundSamples(t, v, 1000).length).toBe(2000);
  });
  it('ほぼ一定なら全部 0', () => {
    const t = Float64Array.from([0, 0.5, 1]);
    const out = toSoundSamples(t, Float64Array.from([3, 3, 3]), 100);
    expect(out.every((x) => x === 0)).toBe(true);
  });
});
