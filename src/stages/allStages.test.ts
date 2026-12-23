// 全 145 面の想定解(T118): 合格し(箱の面は実験が動き)、焼けず、ショートせず、警告がない。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import { lessonStages } from '../learn/stages';
import { evaluateBoard } from './evaluate';
import { allStages } from './index';
import { kitSpacingProblem } from './kit';

describe('全面の想定解', () => {
  it('145 面ある', () => {
    expect(allStages()).toHaveLength(145);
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

  it('信号源は左、OUT は右(パズルの面と単元の面)', () => {
    for (const stage of [...allStages(), ...lessonStages()]) {
      const sources = stage.fixedParts.filter((p) => p.type === 'acSource').map((p) => p.x);
      const outs = stage.markers.filter((m) => m.label.startsWith('OUT')).map((m) => m.x);
      if (sources.length === 0 || outs.length === 0) continue;
      expect(Math.max(...sources), `面 id ${stage.id}`).toBeLessThan(Math.min(...outs));
    }
  });

  it('部品セットの面は値が 2 倍以上離れている(T258)', () => {
    for (const stage of allStages()) if (stage.kit) expect(kitSpacingProblem(stage.kit), `面 ${stage.id}`).toBeNull();
  });

  it('面 1〜20 は部品セットの面で、limits・allowedValues・slots がない(T259)', () => {
    const ids = [1, 31, 2, 32, 3, 4, 5, 38, 6, 7, 39, 8, 9, 33, 10, 11, 12, 13, 14, 15];
    for (const stage of allStages().filter((s) => ids.includes(s.id))) {
      expect(stage.kit, `面 id ${stage.id}`).toBeDefined();
      expect(stage.limits, `面 id ${stage.id}`).toBeUndefined();
      expect(stage.allowedValues, `面 id ${stage.id}`).toBeUndefined();
      expect(stage.slots, `面 id ${stage.id}`).toBeUndefined();
    }
    expect(allStages().filter((s) => ids.includes(s.id))).toHaveLength(20);
  });
});
