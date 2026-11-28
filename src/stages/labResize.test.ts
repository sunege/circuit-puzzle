import { describe, expect, it } from 'vitest';
import { validateBoard } from '../board/model';
import type { BoardState } from '../board/model';
import { constraintsOf } from './types';
import { DEFAULT_LAB_SETTINGS, labInitialBoard, labStageFor } from './lab';
import type { LabSettings } from './lab';
import { resizeLabBoard } from './labResize';

const S: LabSettings = { ...DEFAULT_LAB_SETTINGS };
const M: LabSettings = { ...DEFAULT_LAB_SETTINGS, cols: 21, rows: 15 };
const L: LabSettings = { ...DEFAULT_LAB_SETTINGS, cols: 27, rows: 19 };

function ok(r: ReturnType<typeof resizeLabBoard>): BoardState {
  if (!('board' in r)) throw new Error(r.error);
  return r.board;
}

describe('resizeLabBoard', () => {
  it('小 → 中: 電池が下端にそろったまま 2 行ずれ、validateBoard を通る', () => {
    const b = labInitialBoard(S);
    const withWire: BoardState = { ...b, wires: [{ id: 'w1', from: { x: 3, y: 12 }, to: { x: 6, y: 12 } }] };
    const r = ok(resizeLabBoard(withWire, S, M));
    expect(r.parts[0]).toMatchObject({ x: 0, y: 10 });
    expect(r.wires[0]).toMatchObject({ from: { x: 3, y: 14 }, to: { x: 6, y: 14 } });
    expect(validateBoard(r, constraintsOf(labStageFor(M)))).toEqual([]);
  });

  it('中 → 小: 右にはみ出す・上にはみ出す部品は error(数が入る)', () => {
    const b: BoardState = {
      parts: [
        { id: 'p1', type: 'resistor', x: 18, y: 8, rot: 0, value: 1000 },
        { id: 'p2', type: 'resistor', x: 2, y: 1, rot: 0, value: 1000 },
      ],
      wires: [],
    };
    const r = resizeLabBoard(b, M, S);
    expect('error' in r && r.error).toContain('2 個');
    const b2: BoardState = { ...b, parts: [b.parts[1]] };
    expect('error' in resizeLabBoard(b2, M, S)).toBe(true);
  });

  it('往復で元の盤面に戻り、動かした OUT1 も dy ずれる', () => {
    const b: BoardState = { ...labInitialBoard(S), markerMoves: { OUT1: { x: 8, y: 5 } } };
    const big = ok(resizeLabBoard(b, S, L));
    expect(big.markerMoves?.OUT1).toEqual({ x: 8, y: 11 });
    expect(ok(resizeLabBoard(big, L, S))).toEqual(b);
  });

  it('動かしていない OUT の新しい位置に部品があれば error', () => {
    const b: BoardState = { parts: [{ id: 'p1', type: 'resistor', x: 11, y: 3, rot: 0, value: 1000 }], wires: [] };
    // 小の OUT1 は (12, 3)。中へずらすと部品は (11, 5)、中の OUT1 は (18, 5)。重ならないので成功
    expect('board' in resizeLabBoard(b, S, M)).toBe(true);
    const c: BoardState = { parts: [{ id: 'p1', type: 'resistor', x: 17, y: 3, rot: 0, value: 1000 }], wires: [] };
    // 中の OUT1 は (18, 5)。小 → 中で y=3 → 5 になり本体が重なる
    expect('error' in resizeLabBoard(c, S, M)).toBe(true);
  });
});
