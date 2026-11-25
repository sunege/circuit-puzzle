import { describe, expect, it } from 'vitest';
import { clampShown } from './hintSheet';

describe('clampShown', () => {
  it('開いた段数を 1〜ヒントの数に収める', () => {
    expect(clampShown(3, 0)).toBe(1);
    expect(clampShown(3, 2)).toBe(2);
    expect(clampShown(3, 5)).toBe(3);
    expect(clampShown(2, 3)).toBe(2);
  });
});
