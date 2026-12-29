import { describe, expect, it } from 'vitest';
import type { SourceParams } from '../sim/types';
import { previewColumns } from './sourceEnvelope';

const peak = (p: SourceParams): [number, number] => {
  const { columns } = previewColumns(p, 600);
  return [Math.min(...columns.map((c) => c[0])), Math.max(...columns.map((c) => c[1]))];
};
const am = (hz: number, mod: number): SourceParams => ({ amplitude: 5, hz, mod: { depth: 0.5, hz: mod } });

describe('見本の列ごとの範囲', () => {
  it('AM の山は、搬送波の速さによらず 5 V × 1.5 = 7.5 V(点の間隔とそろう 30 kHz・45 kHz でも)', () => {
    for (const p of [am(1000, 100), am(5000, 150), am(10000, 100), am(30000, 100), am(40000, 100), am(45000, 150), am(100000, 200)]) {
      const [lo, hi] = peak(p);
      expect(Math.abs(hi - 7.5) / 7.5).toBeLessThan(0.02);
      expect(Math.abs(lo + 7.5) / 7.5).toBeLessThan(0.02);
    }
  });
  it('AM の谷は幅が狭い(5 V × 0.5)', () => {
    const { columns } = previewColumns(am(40000, 100), 600);
    const c = columns[225]; // 2 周期の 3/8 = 包絡線の谷
    expect(c[1]).toBeCloseTo(2.5, 1);
    expect(c[0]).toBeCloseTo(-2.5, 1);
  });
  it('遅い波を足した速い波は、足した波に沿って動く', () => {
    const p: SourceParams = { amplitude: 5, hz: 1500, extra: { amplitude: 1, hz: 1 } };
    const { columns, dense } = previewColumns(p, 600);
    expect(dense).toBe(true);
    expect(columns[75][1]).toBeCloseTo(6, 2); // 足した波の山
    expect(columns[225][1]).toBeCloseTo(4, 2); // 足した波の谷
  });
  it('合成波も、形・中心・AM が入る', () => {
    const [lo, hi] = peak({ amplitude: 1, hz: 10, extra: { wave: 'square', amplitude: 2.5, offset: 2.5, hz: 10, mod: { depth: 0.5, hz: 20000 } } });
    expect(hi).toBeCloseTo(1 + 2.5 + 3.75, 2);
    expect(lo).toBeCloseTo(-1 + 2.5 - 3.75, 2);
  });
  it('1 つの波は線で描く。山は大きさどおり、中心のずれも入る', () => {
    const p: SourceParams = { wave: 'square', amplitude: 2.5, offset: 2.5, hz: 100000 };
    expect(previewColumns(p, 600).dense).toBe(false);
    expect(peak(p)).toEqual([0, 5]);
  });
  it('振れ幅が負の波でも、下は上より小さい', () => {
    const [lo, hi] = peak({ amplitude: -5, hz: 10000, extra: { amplitude: 1, hz: 1 } });
    expect(lo).toBeCloseTo(-6, 2);
    expect(hi).toBeCloseTo(6, 2);
  });
});
