import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire } from '../board/model';
import { CELL } from './board/geometry';
import { DOUBLE_TAP_MS, isDoubleTap, pickTarget } from './hit';

// 抵抗: 端子 (1,1)(3,1)、本体の中心 (2,1) = (80,40)
const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1 });
const id = board.parts[0].id;
const c = { x: 2 * CELL, y: 1 * CELL };
const none = { selectedId: null, armed: false };

describe('pickTarget', () => {
  it('接続点だけ・本体だけに当たるときはそれぞれ', () => {
    expect(pickTarget(board, [], 1 * CELL, 1 * CELL, 1, none)).toEqual({ kind: 'point', point: { x: 1, y: 1 } });
    expect(pickTarget(board, [], c.x, c.y, 1, none)).toEqual({ kind: 'part', id });
    expect(pickTarget(board, [], 10 * CELL, 10 * CELL, 1, none)).toEqual({ kind: 'none' });
  });

  // 本体の中心 (2,1) の真下 (2,2) に配線の端点がある。縮小時は本体の当たりも接続点の当たりも広がって重なる
  const withEnd = addWire(board, { x: 2, y: 2 }, { x: 2, y: 5 });

  it('両方に当たるとき、接続点まで 0.35 マス以内なら接続点、そうでなければ本体', () => {
    const near = pickTarget(withEnd, [], c.x, 2 * CELL - 10, 0.5, none); // 端点から 10 px
    expect(near).toEqual({ kind: 'point', point: { x: 2, y: 2 } });
    const far = pickTarget(withEnd, [], c.x, 2 * CELL - 20, 0.5, none); // 端点から 20 px(> 14 px)
    expect(far).toEqual({ kind: 'part', id });
  });

  it('選択中の部品の本体の上は、接続点より部品を優先する', () => {
    const sel = pickTarget(withEnd, [], c.x, 2 * CELL - 10, 0.5, { selectedId: id, armed: false });
    expect(sel).toEqual({ kind: 'part', id });
  });

  it('部品を置く選択中(armed)は接続点を扱わない。配線は最後', () => {
    expect(pickTarget(board, [], 1 * CELL, 1 * CELL, 1, { selectedId: null, armed: true }).kind).toBe('none');
    const w = addWire(EMPTY_BOARD, { x: 1, y: 5 }, { x: 5, y: 5 });
    expect(pickTarget(w, [], 3 * CELL, 5 * CELL, 1, none)).toEqual({ kind: 'wire', id: 'w1', branch: { x: 3, y: 5 } });
  });
});

describe('isDoubleTap', () => {
  it('同じ部品を 300 ms 以内に続けて押したときだけ', () => {
    expect(isDoubleTap({ id: 'p1', time: 1000 }, 'p1', 1000 + DOUBLE_TAP_MS)).toBe(true);
    expect(isDoubleTap({ id: 'p1', time: 1000 }, 'p1', 1000 + DOUBLE_TAP_MS + 1)).toBe(false);
    expect(isDoubleTap({ id: 'p1', time: 1000 }, 'p2', 1100)).toBe(false);
    expect(isDoubleTap(null, 'p1', 1100)).toBe(false);
  });
});
