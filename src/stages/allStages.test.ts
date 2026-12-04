// 全 101 面の想定解(T118): 合格し(箱の面は実験が動き)、焼けず、ショートせず、警告がない。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { allStages } from './index';

describe('全面の想定解', () => {
  it('101 面ある', () => {
    expect(allStages()).toHaveLength(101);
  });

  for (const stage of allStages()) {
    it(`面 ${stage.id}: ${stage.title}`, () => {
      const board = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
      const ev = evaluateBoard(stage, { ...board, ...(stage.reference.repaired ? { repaired: stage.reference.repaired } : {}) });
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings ?? []).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.short).toBe(false);
      if (stage.blackBox) expect(ev.sim).toBeDefined(); // 答える面は測るだけでは合格にならない
      else expect(ev.judge?.passed).toBe(true);
    });
  }
});
