import { describe, expect, it } from 'vitest';
import { addPenPoint, PEN_MAX_POINTS, undoPenPoint } from '../board/pen';
import { gridToScreen, PEN_CELL, PEN_SIZE, screenToGrid } from './penGridModel';

describe('絵を描く操作', () => {
  it('点を足す。元の配列は変えない', () => {
    const a: [number, number][] = [[0, 0]];
    const b = addPenPoint(a, [1, 2]);
    expect(b).toEqual([[0, 0], [1, 2]]);
    expect(a).toEqual([[0, 0]]);
  });
  it('同じ点の続けて 2 回は足さない(離れた同じ点は足す)', () => {
    const a = addPenPoint([], [2, 2]);
    expect(addPenPoint(a, [2, 2])).toBe(a);
    expect(addPenPoint(addPenPoint(a, [0, 0]), [2, 2])).toHaveLength(3);
  });
  it('40 点で止まる', () => {
    let pts: [number, number][] = [];
    for (let k = 0; k < 50; k++) pts = addPenPoint(pts, [k % 2, 0]);
    expect(pts).toHaveLength(PEN_MAX_POINTS);
  });
  it('1 つ戻すで最後が消える。0 点で戻しても 0 点', () => {
    expect(undoPenPoint([[0, 0], [1, 1]])).toEqual([[0, 0]]);
    expect(undoPenPoint([])).toEqual([]);
  });
});

describe('方眼の座標', () => {
  it('上が +Y。真ん中が (0,0)', () => {
    expect(gridToScreen(0, 0)).toEqual([PEN_SIZE / 2, PEN_SIZE / 2]);
    expect(gridToScreen(0, 5)[1]).toBeLessThan(gridToScreen(0, -5)[1]);
    expect(gridToScreen(5, 0)[0]).toBeGreaterThan(gridToScreen(-5, 0)[0]);
  });
  it('全部の格子点で往復が一致する', () => {
    for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) expect(screenToGrid(...gridToScreen(x, y))).toEqual([x, y]);
  });
  it('当たりは点の間の半分の範囲。外側は端の点', () => {
    const [px, py] = gridToScreen(1, -2);
    expect(screenToGrid(px + PEN_CELL * 0.51, py - PEN_CELL * 0.51)).toEqual([2, -1]);
    expect(screenToGrid(px + PEN_CELL * 0.49, py + PEN_CELL * 0.49)).toEqual([1, -2]);
    expect(screenToGrid(-50, 9999)).toEqual([-5, -5]);
  });
});
