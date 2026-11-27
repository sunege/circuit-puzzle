import { describe, expect, it } from 'vitest';
import { pathYAt } from './graphCursor';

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
