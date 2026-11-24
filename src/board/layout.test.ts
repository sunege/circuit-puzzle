import { describe, expect, it } from 'vitest';
import { placementConflict, terminalJunctions, wireGridPoints } from './layout';
import { addPart, addWire, EMPTY_BOARD } from './model';
import type { BoardState } from './model';

const board = (...parts: Parameters<typeof addPart>[1][]): BoardState =>
  parts.reduce<BoardState>((b, p) => addPart(b, p), EMPTY_BOARD);

describe('wireGridPoints', () => {
  it('縦横の配線は線分上のすべての格子点', () => {
    expect(wireGridPoints({ from: { x: 1, y: 2 }, to: { x: 4, y: 2 } })).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
    expect(wireGridPoints({ from: { x: 3, y: 5 }, to: { x: 3, y: 3 } })).toHaveLength(3);
  });
  it('斜めの配線は、線分上にある格子点だけ', () => {
    expect(wireGridPoints({ from: { x: 0, y: 0 }, to: { x: 2, y: 2 } })).toHaveLength(3);
    expect(wireGridPoints({ from: { x: 0, y: 0 }, to: { x: 1, y: 2 } })).toHaveLength(2); // 途中に格子点なし
  });
});

describe('placementConflict', () => {
  const b = board({ type: 'resistor', x: 5, y: 5 }); // 端子 (5,5)(7,5)、本体 (6,5)

  it('本体 × 本体', () => {
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 5, rot: 0 })).not.toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 4, rot: 90 })).not.toBeNull(); // 本体 (5,5)... 端子と
  });
  it('本体 × 端子(どちらの向きも)', () => {
    expect(placementConflict(b, { type: 'resistor', x: 4, y: 5, rot: 0 })).not.toBeNull(); // 本体 (5,5) = 端子
    expect(placementConflict(b, { type: 'resistor', x: 6, y: 4, rot: 90 })).not.toBeNull(); // 端子 (6,5) = 本体
  });
  it('端子 × 端子は許す', () => {
    expect(placementConflict(b, { type: 'resistor', x: 7, y: 5, rot: 0 })).toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 7, y: 3, rot: 90 })).toBeNull(); // (7,3)-(7,5)
  });
  it('離れていれば重ならない。ignoreId で自分自身を外せる', () => {
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 7, rot: 0 })).toBeNull();
    expect(placementConflict(b, { type: 'resistor', x: 5, y: 5, rot: 0 }, 'p1')).toBeNull();
  });
  it('切替スイッチの 2 つの本体の点', () => {
    const s = board({ type: 'spdt', x: 2, y: 2 }); // 本体 (3,2)(4,2)、端子 (2,2)(4,1)(4,3)
    expect(placementConflict(s, { type: 'resistor', x: 3, y: 1, rot: 90 })).not.toBeNull(); // 端子 (3,2)
    expect(placementConflict(s, { type: 'resistor', x: 4, y: 0, rot: 90 })).not.toBeNull(); // 端子 (4,2) = 2 つ目の本体
    expect(placementConflict(s, { type: 'resistor', x: 3, y: 3, rot: 0 })).not.toBeNull(); // 本体 (4,3) = 端子 b
    expect(placementConflict(s, { type: 'resistor', x: 5, y: 1, rot: 90 })).toBeNull();
  });
  it('本体 × 配線(途中の点と端点)。端子の上を通るのは許す', () => {
    const w = addWire(EMPTY_BOARD, { x: 6, y: 2 }, { x: 6, y: 8 });
    expect(placementConflict(w, { type: 'resistor', x: 5, y: 5, rot: 0 })).not.toBeNull(); // 途中の (6,5)
    expect(placementConflict(w, { type: 'resistor', x: 5, y: 2, rot: 0 })).not.toBeNull(); // 端点 (6,2)
    expect(placementConflict(w, { type: 'resistor', x: 6, y: 5, rot: 0 })).toBeNull(); // 端子 (6,5) が線の上
  });
});

describe('terminalJunctions', () => {
  it('2 つ以上の端子が集まる点だけ', () => {
    const b = board({ type: 'resistor', x: 0, y: 0 }, { type: 'resistor', x: 2, y: 0 }, { type: 'resistor', x: 5, y: 5 });
    expect(terminalJunctions(b)).toEqual([{ x: 2, y: 0 }]);
  });
});
