import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { withFixedParts } from '../board/model';
import { devPlaceBoard } from './devPlace';

describe('devPlaceBoard(開発用の部品置き)', () => {
  // 面 1 は抵抗の上限がある面。上限・手持ちを無視して置ける
  const stage = getStage(1);
  const start = withFixedParts(stage.fixedParts, stage.reference);

  it('上限を無視して、指定の向き・値で 1 個足す', () => {
    let board = start;
    for (const y of [1, 3, 5]) {
      const r = devPlaceBoard(board, stage, 'resistor', 0, y, 0, 1000);
      expect(r.ok).toBe(true);
      if (r.ok) board = r.board;
    }
    expect(board.parts).toHaveLength(start.parts.length + 3);
    const last = board.parts[board.parts.length - 1];
    expect(last).toMatchObject({ type: 'resistor', x: 0, y: 5, rot: 0, value: 1000 });
  });

  it('値を省くとカタログの既定値、交流電源には仮の params', () => {
    const r = devPlaceBoard(start, stage, 'acSource', 0, 1, 90);
    expect(r.ok && r.board.parts[r.board.parts.length - 1]).toMatchObject({ type: 'acSource', rot: 90, params: { amplitude: 5, hz: 10 } });
  });

  it('知らない種類・向き・盤の外・GND レール・重なりは理由を返す', () => {
    const fail = (...args: [string, number, number, number?]) => {
      const r = devPlaceBoard(start, stage, ...args);
      return r.ok ? null : r.reason;
    };
    expect(fail('transistor', 0, 1)).toMatch(/知らない種類/);
    expect(fail('resistor', 0, 1, 45)).toMatch(/向き/);
    expect(fail('resistor', 12, 1)).toMatch(/ボードの外/);
    expect(fail('resistor', 0, stage.ground.y)).not.toBeNull();
    const p = start.parts[0];
    expect(fail(p.type, p.x, p.y, p.rot)).not.toBeNull();
  });
});
