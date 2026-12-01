import { describe, expect, it } from 'vitest';
import { DEFAULT_LAB_VIEW, isHidden, toggleHidden, visibleItems } from './labView';

describe('toggleHidden', () => {
  it('2 回で元に戻る', () => {
    const once = toggleHidden(DEFAULT_LAB_VIEW, 1);
    expect(isHidden(once, 1)).toBe(true);
    expect(toggleHidden(once, 1).hidden).toEqual([false, false]);
  });
  it('長さの足りない hidden に p = 2 を押すと長さ 3', () => {
    expect(toggleHidden(DEFAULT_LAB_VIEW, 2).hidden).toEqual([false, false, true]);
  });
  it('隠した測定点を縦軸の範囲の元から外す', () => {
    const series = [[0, 1], [0, 9]];
    const view = toggleHidden(DEFAULT_LAB_VIEW, 1);
    expect(Math.max(...visibleItems(series, view).flat())).toBe(1);
    expect(Math.max(...visibleItems(series, DEFAULT_LAB_VIEW).flat())).toBe(9);
  });
});
