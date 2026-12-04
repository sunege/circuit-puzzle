import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { placeCheck } from './placement';
import { moveTurned, placeTurned } from './autoTurn';

const stage = { board: { cols: 12, rows: 8 }, limits: { resistor: 5 } } as unknown as Parameters<typeof placeTurned>[1];

/** 部品の本体(x+1, y)の左右 1 マスずつの端子まで含めて、横に置くと (x..x+2, y) を使う。縦の隙間は両側を塞いで作る。 */
function narrow() {
  let b = EMPTY_BOARD;
  // 縦向きの抵抗を 2 本(中心 (2,3) と (4,3))。その間の横 1 マスは、横向きの抵抗(端子が (2,3)・(4,3))だと本体に当たるが、縦なら入る
  b = addPart(b, { type: 'resistor', x: 2, y: 2, rot: 90, value: 100 });
  b = addPart(b, { type: 'resistor', x: 4, y: 2, rot: 90, value: 100 });
  return b;
}

describe('autoTurn', () => {
  it('横に入らなくても、縦なら置ける', () => {
    const b = narrow();
    const r = placeTurned(b, stage, 'resistor:100', 2, 3);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.turned).toBe(true);
      expect([90, 270]).toContain(r.rot);
    }
  });
  it('回しても置けない所では rot 0 の理由が返る', () => {
    const r = placeTurned(narrow(), stage, 'resistor:100', 3, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe(placeCheck(narrow(), stage, 'resistor:100', 3, 3).ok ? '' : (placeCheck(narrow(), stage, 'resistor:100', 3, 3) as { reason: string }).reason);
  });
  it('上限に達しているときは回さない', () => {
    const lim = { board: stage.board, limits: { resistor: 2 } } as unknown as Parameters<typeof placeTurned>[1];
    const r = placeTurned(narrow(), lim, 'resistor:100', 2, 3);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('これ以上は置けません');
  });
  it('動かすときも回して入る', () => {
    let b = narrow();
    b = addPart(b, { type: 'resistor', x: 0, y: 6, value: 100 });
    const id = b.parts[b.parts.length - 1].id;
    const r = moveTurned(b, stage, id, 2, 3);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.turned).toBe(true);
      expect(r.board.parts.find((p) => p.id === id)?.rot).not.toBe(0);
    }
  });
});
