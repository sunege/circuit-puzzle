import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../../game/progress';
import { getLessonStage } from '../../learn/stages';
import { getStage } from '../../stages';
import { withPlayerFixtures } from '../../stages/types';
import { recordClear } from './playPassModel';

const ALL = { clear: true, precision: true, cost: true };

describe('recordClear(T144)', () => {
  it('単元の面に合格しても save.stages とコインは変わらない', () => {
    const save = createInitialSave();
    const stage = getLessonStage(801);
    const r = recordClear(save, stage, ALL, withPlayerFixtures(stage, stage.reference));
    expect(r.save).toBe(save);
    expect(r.coinsEarned).toBe(0);
  });

  it('ふつうの面はクリアとコインを記録する', () => {
    const save = createInitialSave();
    const stage = getStage(1);
    const r = recordClear(save, stage, ALL, withPlayerFixtures(stage, stage.reference));
    expect(r.save.stages[1]?.stars).toEqual(ALL);
    expect(r.coinsEarned).toBeGreaterThan(0);
    expect(r.save.coins).toBe(save.coins + r.coinsEarned);
  });
});
