import { describe, expect, it } from 'vitest';
import { sliceSweep, spotAt } from './scope';

// (0,0) (10,10) (20,0) (30,10)
const xy = [0, 0, 10, 10, 20, 0, 30, 10];

describe('sliceSweep', () => {
  it('小数の添字の端は隣の点の間を補間する', () => {
    expect(sliceSweep(xy, 0, 1.5)).toBe('0.0,0.0 10.0,10.0 15.0,5.0');
    expect(sliceSweep(xy, 0.5, 2)).toBe('5.0,5.0 10.0,10.0 20.0,0.0');
  });
  it('範囲外は端に丸め、空や逆順は空文字', () => {
    expect(sliceSweep(xy, -3, 99)).toBe('0.0,0.0 10.0,10.0 20.0,0.0 30.0,10.0');
    expect(sliceSweep([], 0, 1)).toBe('');
    expect(sliceSweep(xy, 2, 1)).toBe('');
  });
  it('頭が 0 のときは 1 点だけ(線にはならない)', () => {
    expect(sliceSweep(xy, 0, 0)).toBe('0.0,0.0 0.0,0.0');
  });
});

describe('spotAt', () => {
  it('進み具合 0・1 で左端・右端、途中は補間', () => {
    expect(spotAt(xy, 0)).toEqual({ x: 0, y: 0 });
    expect(spotAt(xy, 1)).toEqual({ x: 30, y: 10 });
    const mid = spotAt(xy, 0.5);
    expect(mid.x).toBeCloseTo(15);
    expect(mid.y).toBeCloseTo(5);
  });
});
