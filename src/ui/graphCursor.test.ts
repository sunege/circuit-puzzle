import { describe, expect, it } from 'vitest';
import { formatReading, pathYAt, tipPlace } from './graphCursor';

// (0,0) (10,10) (20,0)
const xy = [0, 0, 10, 10, 20, 0];

describe('pathYAt', () => {
  it('隣の点の間を補間する', () => {
    expect(pathYAt(xy, 5)).toBeCloseTo(5);
    expect(pathYAt(xy, 15)).toBeCloseTo(5);
    expect(pathYAt(xy, 10)).toBeCloseTo(10);
  });
  it('範囲の外・空は null', () => {
    expect(pathYAt(xy, -5)).toBeNull();
    expect(pathYAt(xy, 25)).toBeNull();
    expect(pathYAt([], 1)).toBeNull();
  });
});

describe('formatReading', () => {
  it('V は水平カーソルの読みと同じ・mA は有効数字 3 桁で負号は −', () => {
    expect(formatReading({ value: 2.3456, unit: 'V' })).toBe('2.35 V');
    expect(formatReading({ value: -0.5234, unit: 'mA' })).toBe('−0.523 mA');
    expect(formatReading({ value: 1e-12, unit: 'mA' })).toBe('0.00 mA');
  });
});

describe('tipPlace', () => {
  const box = { x0: 40, x1: 300, y0: 180, y1: 20 };
  it('点の右上に出す', () => {
    expect(tipPlace(box, 100, 100, 60)).toEqual({ x: 108, y: 76 });
  });
  it('右端を越えるなら左、上端の時刻の札にかかるなら下', () => {
    expect(tipPlace(box, 280, 100, 60).x).toBe(212);
    expect(tipPlace(box, 100, 40, 60).y).toBe(48);
  });
});
