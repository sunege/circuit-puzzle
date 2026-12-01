import { describe, expect, it } from 'vitest';
import { zoomTimeLabel } from './graphGrid';

describe('zoomTimeLabel(T126)', () => {
  it('小数の桁は div に合わせる', () => {
    expect(zoomTimeLabel(1.995, 1e-3, false)).toBe('1.995');
    expect(zoomTimeLabel(2, 0.1, false)).toBe('2.0');
    expect(zoomTimeLabel(0.0125, 1e-3, true)).toBe('13'); // ms 表記: 1 ms/div は整数
    expect(zoomTimeLabel(0.01234, 1e-5, true)).toBe('12.34');
  });
});
