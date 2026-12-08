// 全 109 面の想定解(T118): 合格し(箱の面は実験が動き)、焼けず、ショートせず、警告がない。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { allStages } from './index';
import { kitSpacingProblem } from './kit';

describe('全面の想定解', () => {
  it('109 面ある', () => {
    expect(allStages()).toHaveLength(109);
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

  it('部品セットの面は値が 2 倍以上離れている(T258)', () => {
    for (const stage of allStages()) if (stage.kit) expect(kitSpacingProblem(stage.kit), `面 ${stage.id}`).toBeNull();
  });
});
