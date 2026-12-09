import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubSvgDocument } from './fakeSvgDoc';
import { envelopeBins } from '../judge/envelope';
import { envelope } from './graphLab';
import type { EnvSeries } from './graphLab';
import { envelopeBand, outputBandPolygon, zigzagPath } from './graphEnvelope';

const am = (dur: number, dt: number): { times: Float64Array; values: Float64Array } => {
  const n = Math.round(dur / dt) + 1;
  const times = Float64Array.from({ length: n }, (_, i) => i * dt);
  return { times, values: Float64Array.from(times, (t) => 2 * (1 + 0.5 * Math.sin(2 * Math.PI * 100 * t)) * Math.sin(2 * Math.PI * 5000 * t)) };
};

beforeEach(stubSvgDocument);
afterEach(() => vi.unstubAllGlobals());

describe('キャリアのある面のグラフ(T219)', () => {
  it('目標の帯は区間の中央に並び、range は上と下の両方', () => {
    const env = { hi: Float64Array.from([1, 2, 3, 4]), lo: Float64Array.from([-1, -2, -3, -4]) };
    const b = envelopeBand(env, 0.04);
    expect(b.hi.t0).toBeCloseTo(0.005, 12);
    expect(b.hi.t1).toBeCloseTo(0.035, 12);
    expect(Array.from(b.range)).toEqual([1, 2, 3, 4, -1, -2, -3, -4]);
  });

  it('出力の縦の線(実験室と同じ envelope の 200 列)は判定の包絡線と同じ値', () => {
    const { times, values } = am(0.03, 1e-6);
    const g = envelope(times, values, 0, 0.03, 200);
    const j = envelopeBins(times, values, 0.03, 200);
    for (let i = 0; i < 200; i++) {
      expect(g.max[i]).toBeCloseTo(j.hi[i], 12);
      expect(g.min[i]).toBeCloseTo(j.lo[i], 12);
    }
  });

  it('zigzagPath は列ごとに (x, 最大) → (x, 最小)。EnvSeries でなければ null', () => {
    const series: EnvSeries = { t0: 0, t1: 1, values: [0, 0], max: Float64Array.from([2, 3]), min: Float64Array.from([-2, -1]) };
    expect(Array.from(zigzagPath(series, (i) => i * 10, (v) => -v) ?? [])).toEqual([0, -2, 0, 2, 10, -3, 10, 1]);
    expect(zigzagPath({ t0: 0, t1: 1, values: [0] }, (i) => i, (v) => v)).toBeNull();
  });

  it('outputBandPolygon は上の端を左から右、下の端を右から左へたどる。EnvSeries でなければ null(T270)', () => {
    const series: EnvSeries = { t0: 0, t1: 1, values: [0, 0, 0], max: Float64Array.from([1, 2, 3]), min: Float64Array.from([-1, -2, -3]) };
    const poly = outputBandPolygon(series, 1, (_, i) => i * 10, (v) => -v);
    expect(poly?.getAttribute('class')).toBe('g-out-band probe-1');
    expect(poly?.getAttribute('points')).toBe('0.0,-1.0 10.0,-2.0 20.0,-3.0 20.0,3.0 10.0,2.0 0.0,1.0');
    expect(outputBandPolygon({ t0: 0, t1: 1, values: [0] }, 0, (_, i) => i, (v) => v)).toBeNull();
  });
});
