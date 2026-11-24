import { describe, expect, it } from 'vitest';
import { bandHalfWidth, niceTicks, unitOf } from './graph';
import { getStage } from '../stages';

describe('niceTicks', () => {
  it('1・2・5 刻みで範囲を覆う', () => {
    expect(niceTicks(0, 9, 5)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(-6, 6, 5)).toContain(0);
  });
  it('幅が 0 なら 1 点だけ返す', () => {
    expect(niceTicks(3, 3)).toEqual([3]);
  });
  it('小さな値(mA 相当)でも刻みが丸まる', () => {
    const t = niceTicks(0, 0.012, 5);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeLessThanOrEqual(0.012 + 1e-12);
    expect(t.every((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-9)).toBe(true);
  });
});

describe('bandHalfWidth', () => {
  it('許容幅 × 振り幅', () => {
    expect(bandHalfWidth([0, 10], 0.05)).toBeCloseTo(0.5);
  });
  it('直流(振り幅 0)は |平均| を分母にする', () => {
    expect(bandHalfWidth([6, 6, 6], 0.05)).toBeCloseTo(0.3);
  });
  it('すべて 0 なら分母 1', () => {
    expect(bandHalfWidth([0, 0], 0.05)).toBeCloseTo(0.05);
  });
});

describe('unitOf', () => {
  it('面 3 は mA、面 1 は V', () => {
    expect(unitOf(getStage(3)).label).toBe('mA');
    expect(unitOf(getStage(1)).label).toBe('V');
  });
});
