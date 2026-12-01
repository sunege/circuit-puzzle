import { describe, expect, it } from 'vitest';
import { envelope } from './graphLab';

const sine = (hz: number, dt: number, dur: number) => {
  const n = Math.round(dur / dt) + 1;
  const times = Float64Array.from({ length: n }, (_, i) => i * dt);
  return { times, values: Float64Array.from(times, (t) => 5 * Math.sin(2 * Math.PI * hz * t)) };
};

describe('envelope(T124)', () => {
  it('500 Hz は全列が ±振幅の帯になる', () => {
    const { times, values } = sine(500, 5e-5, 1);
    const e = envelope(times, values, 0, 1, 300);
    for (let c = 0; c < 300; c++) {
      expect(e.max[c]).toBeGreaterThan(4.9);
      expect(e.min[c]).toBeLessThan(-4.9);
    }
  });
  it('1 Hz は細い線', () => {
    const { times, values } = sine(1, 1e-4, 1);
    const e = envelope(times, values, 0, 1, 300);
    for (let c = 0; c < 300; c++) expect(e.max[c] - e.min[c]).toBeLessThan(0.11);
  });
  it('ステップより列が多いときは補間で min = max', () => {
    const times = Float64Array.from({ length: 10 }, (_, i) => i);
    const values = Float64Array.from(times, (t) => t * 2);
    const e = envelope(times, values, 0, 9, 100);
    for (let c = 0; c < 100; c++) expect(e.min[c]).toBe(e.max[c]);
    expect(e.max[50]).toBeCloseTo(2 * (9 * 50.5) / 100, 6);
  });
  it('窓が途中で終わるとき、最後の列に窓より後のステップを入れない(T126)', () => {
    const times = Float64Array.from({ length: 101 }, (_, i) => i / 100);
    const values = Float64Array.from(times, (t) => (t > 0.5 ? 100 : t));
    const e = envelope(times, values, 0.2, 0.5, 30);
    expect(e.max[29]).toBeCloseTo(0.5, 9);
  });
});
