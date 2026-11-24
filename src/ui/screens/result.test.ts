import { describe, expect, it } from 'vitest';
import { remainingStarsText } from './result';

describe('remainingStarsText', () => {
  const stars = (clear: boolean, precision: boolean, cost: boolean) => ({ clear, precision, cost });

  it('星が 2 つなら、取っていない星の名前を出す', () => {
    expect(remainingStarsText(true, stars(true, true, false))).toBe('あと: コスト');
    expect(remainingStarsText(true, stars(true, false, true))).toBe('あと: 精度');
  });

  it('取っていない星が複数なら「・」でつなぐ', () => {
    expect(remainingStarsText(true, stars(true, false, false))).toBe('あと: 精度・コスト');
  });

  it('3 つそろっている・未クリア・記録なしは出さない', () => {
    expect(remainingStarsText(true, stars(true, true, true))).toBeNull();
    expect(remainingStarsText(false, stars(false, false, false))).toBeNull();
    expect(remainingStarsText(true, undefined)).toBeNull();
  });
});
