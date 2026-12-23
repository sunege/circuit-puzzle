import { describe, expect, it } from 'vitest';
import { pinScale } from './terminalMarks';

describe('pinScale(図の中のラッチの端子の名前。T384)', () => {
  it('図の文字の大きさまで拡大し、元の 14 px より小さくはしない', () => {
    expect(14 * pinScale(24).k).toBeCloseTo(24, 6);
    expect(pinScale(10)).toEqual({ k: 1, inward: 0 });
    expect(pinScale(40).k).toBe(2);
  });
  it('拡大した上線は、箱の上の端(中心から 56)より 3 px 以上内側に収まる', () => {
    for (const font of [14, 18, 22, 24, 28, 40]) {
      const { k, inward } = pinScale(font);
      expect(40 - inward + 8.5 * k, `${font} px`).toBeLessThanOrEqual(53 + 1e-9);
    }
  });
});
