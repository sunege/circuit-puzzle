import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire } from '../../board/model';
import type { BoardState } from '../../board/model';
import { pressOnSelection } from './selectionDrag';
import { moveSelection } from './selectionMove';

const stage = { board: { cols: 16, rows: 10 } };

// p1: (2,3)-(4,3)、p2: (6,3)-(8,3)、w1: その間、w2: p2 の右の端子から外へ(選ばない)、p3: 離れた所
const board: BoardState = (() => {
  let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 3, rot: 0 });
  b = addPart(b, { type: 'resistor', x: 6, y: 3, rot: 0 });
  b = addWire(b, { x: 4, y: 3 }, { x: 6, y: 3 });
  b = addWire(b, { x: 8, y: 3 }, { x: 8, y: 6 });
  b = addPart(b, { type: 'resistor', x: 11, y: 3, rot: 0 });
  return b;
})();
const sel = { parts: ['p1', 'p2'], wires: ['w1'] };

describe('moveSelection', () => {
  it('選んだ部品と配線が一緒にずれ、選んでいない配線は元のまま', () => {
    const r = moveSelection(board, stage, sel, 0, 2);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const at = (id: string) => r.board.parts.find((p) => p.id === id);
    expect(at('p1')).toMatchObject({ x: 2, y: 5 });
    expect(at('p2')).toMatchObject({ x: 6, y: 5 });
    expect(at('p3')).toBe(board.parts[2]);
    expect(r.board.wires.find((w) => w.id === 'w1')).toMatchObject({ from: { x: 4, y: 5 }, to: { x: 6, y: 5 } });
    expect(r.board.wires.find((w) => w.id === 'w2')).toBe(board.wires[1]);
  });

  it('(2, 0) 動かすと全部が 2 マスずれる', () => {
    const b = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 3, rot: 0 });
    const b2 = addWire(addPart(b, { type: 'resistor', x: 6, y: 3, rot: 0 }), { x: 4, y: 3 }, { x: 6, y: 3 });
    const r = moveSelection(b2, stage, sel, 2, 0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.board.parts.map((p) => [p.x, p.y])).toEqual([
      [4, 3],
      [8, 3],
    ]);
    expect(r.board.wires[0]).toMatchObject({ id: 'w1', from: { x: 6, y: 3 }, to: { x: 8, y: 3 } });
  });

  it('動かしていない部品と重なると失敗して理由を返す', () => {
    const r = moveSelection(board, stage, sel, 4, 0); // p2 が p3 に重なる
    expect(r).toEqual({ ok: false, reason: 'ほかの部品と重なります' });
  });

  it('盤の外に出ると失敗して理由を返す', () => {
    expect(moveSelection(board, stage, sel, -3, 0)).toEqual({ ok: false, reason: 'ボードの外には置けません' });
    expect(moveSelection(board, stage, { parts: [], wires: ['w2'] }, 0, 4)).toEqual({ ok: false, reason: 'ボードの外には置けません' });
  });

  it('GND の行に本体が乗ると失敗する', () => {
    const r = moveSelection(board, { ...stage, ground: { y: 5 } }, sel, 0, 2);
    expect(r).toEqual({ ok: false, reason: 'GND レールの上には部品の本体を置けません' });
  });

  it('(0, 0) は同じ参照、id は変えない', () => {
    const r0 = moveSelection(board, stage, sel, 0, 0);
    expect(r0.ok && r0.board).toBe(board);
    const r = moveSelection(board, stage, sel, 0, 1);
    if (r.ok) expect(r.board).not.toBe(board);
    if (r.ok) expect(r.board.parts.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });
});

describe('pressOnSelection', () => {
  const at = (gx: number, gy: number) => ({ x: gx * 40, y: gy * 40 });
  it('選んだ部品・配線の上なら true(短い配線の真ん中で接続点に当たっても)、点の真上は false', () => {
    expect(pressOnSelection(board, sel, { kind: 'part', id: 'p1' }, at(3, 3), 1)).toBe(true);
    expect(pressOnSelection(board, sel, { kind: 'part', id: 'p3' }, at(12, 3), 1)).toBe(false);
    expect(pressOnSelection(board, sel, { kind: 'wire', id: 'w2', branch: null }, at(8, 4.5), 1)).toBe(false);
    // 縮小して接続点 (4,3) の当たりに入っても、w1 の途中なら動かす
    expect(pressOnSelection(board, sel, { kind: 'point', point: { x: 4, y: 3 } }, at(5, 3), 0.4)).toBe(true);
    expect(pressOnSelection(board, sel, { kind: 'point', point: { x: 4, y: 3 } }, at(4.1, 3), 0.4)).toBe(false);
    expect(pressOnSelection(board, null, { kind: 'part', id: 'p1' }, at(3, 3), 1)).toBe(false);
  });
});
