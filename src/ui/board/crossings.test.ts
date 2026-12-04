import { describe, expect, it } from 'vitest';
import type { BoardState, Marker, PlacedPart } from '../../board/model';
import { wireCrossings } from './crossings';

const w = (id: string, x1: number, y1: number, x2: number, y2: number) => ({ id, from: { x: x1, y: y1 }, to: { x: x2, y: y2 } });
const board = (wires: ReturnType<typeof w>[], parts: PlacedPart[] = []): BoardState => ({ parts, wires });
const cross = [w('w1', 0, 2, 4, 2), w('w2', 2, 0, 2, 4)];

describe('wireCrossings', () => {
  it('十字は 1 つ返り、縦の配線が under になる', () => {
    expect(wireCrossings(board(cross), [])).toEqual([{ point: { x: 2, y: 2 }, under: 'w2' }]);
  });
  it('交点に 3 本目の線の端があるときは返らない', () => {
    expect(wireCrossings(board([...cross, w('w3', 2, 2, 3, 2)]), [])).toEqual([]);
  });
  it('交点に端子や印の点があるときは返らない', () => {
    const marker: Marker = { label: 'OUT', x: 2, y: 2 } as Marker;
    expect(wireCrossings(board(cross), [marker])).toEqual([]);
    const part = { id: 'r1', type: 'resistor', x: 2, y: 2, rot: 0, params: {} } as unknown as PlacedPart;
    expect(wireCrossings(board(cross, [part]), [])).toEqual([]);
  });
  it('L 字・T 字は返らない', () => {
    expect(wireCrossings(board([w('a', 0, 2, 2, 2), w('b', 2, 2, 2, 4)]), [])).toEqual([]);
    expect(wireCrossings(board([w('a', 0, 2, 4, 2), w('b', 2, 2, 2, 4)]), [])).toEqual([]);
  });
  it('平行な線は返らない', () => {
    expect(wireCrossings(board([w('a', 0, 2, 4, 2), w('b', 0, 3, 4, 3), w('c', 1, 2, 3, 2)]), [])).toEqual([]);
  });
});
