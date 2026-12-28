import { describe, expect, it } from 'vitest';
import { chFraction, fitScale, gridRange, moveScale, zoomScale } from './scopeScale';

describe('8 目盛りの範囲(gridRange)', () => {
  it.each([
    [0, 9.9, 2, -4, 12],
    [-5.2, 10, 2, -6, 10],
    [0, 5.5, 1, -1, 7],
    [-0.011, 0.011, 0.005, -0.02, 0.02],
    [-12, 12, 5, -20, 20],
    [0, 60, 10, -10, 70],
  ])('%s〜%s は %s V/div で %s〜%s', (lo, hi, div, wantLo, wantHi) => {
    const r = gridRange(lo, hi);
    expect(r.div).toBeCloseTo(div, 9);
    expect(r.lo).toBeCloseTo(wantLo, 9);
    expect(r.hi).toBeCloseTo(wantHi, 9);
  });
});

describe('CH の縦軸(ChScale)', () => {
  it('±20 mV の線は 5 mV/div で 0 V が中央。20 mV を少しでも超えると 10 mV/div', () => {
    expect(fitScale(-0.02, 0.02)).toEqual({ div: 0.005, pos: 0 });
    expect(fitScale(-0.0201, 0.0201)).toEqual({ div: 0.01, pos: 0 });
  });

  it('直流の上の小さな波は、中央を線に合わせる(0 V は枠の外)', () => {
    expect(fitScale(4.9, 5.1)).toEqual({ div: 0.05, pos: -100 });
  });

  it('目盛りは 5 V/div まで', () => {
    expect(fitScale(0, 60)).toEqual({ div: 5, pos: -6 });
  });

  it('高さは下端が 0・上端が 1。pos が大きいほど線が上', () => {
    expect(chFraction({ div: 1, pos: 0 }, 0)).toBeCloseTo(0.5, 9);
    expect(chFraction({ div: 1, pos: 0 }, 4)).toBeCloseTo(1, 9);
    expect(chFraction(moveScale({ div: 1, pos: 0 }, 1), 0)).toBeCloseTo(0.625, 9);
    expect(chFraction(moveScale({ div: 1, pos: 0 }, -1), 0)).toBeCloseTo(0.375, 9);
  });

  it('拡大・縮小は画面の中央の電圧を保つ', () => {
    expect(zoomScale({ div: 2, pos: -5 }, 1)).toEqual({ div: 1, pos: -10 });
    expect(zoomScale({ div: 1, pos: -10 }, -1)).toEqual({ div: 2, pos: -5 });
  });

  it('端の目盛り(1 mV・5 V)ではそれ以上動かない', () => {
    const fine = { div: 0.001, pos: 1 };
    const coarse = { div: 5, pos: 1 };
    expect(zoomScale(fine, 1)).toBe(fine);
    expect(zoomScale(coarse, -1)).toBe(coarse);
  });
});
