import { describe, expect, it } from 'vitest';
import { seriesValueAt } from './graphGeometry';

describe('seriesValueAt', () => {
  const series = { t0: 0, t1: 2, values: [0, 10, 4] };
  it('等間隔の点の間を直線で補う', () => {
    expect(seriesValueAt(series, 0.5)).toBeCloseTo(5);
    expect(seriesValueAt(series, 1)).toBeCloseTo(10);
    expect(seriesValueAt(series, 1.5)).toBeCloseTo(7);
    expect(seriesValueAt(series, 2)).toBeCloseTo(4);
  });
  it('範囲の外・空は null', () => {
    expect(seriesValueAt(series, -0.1)).toBeNull();
    expect(seriesValueAt(series, 2.1)).toBeNull();
    expect(seriesValueAt({ t0: 0, t1: 1, values: [] }, 0.5)).toBeNull();
  });
  it('拡大で切り出した点列(t0 > 0)', () => {
    expect(seriesValueAt({ t0: 1, t1: 2, values: [2, 4] }, 1.25)).toBeCloseTo(2.5);
    expect(seriesValueAt({ t0: 1, t1: 2, values: [2, 4] }, 0.5)).toBeNull();
  });
});
