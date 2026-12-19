import { describe, expect, it } from 'vitest';
import { applyClear, createInitialSave } from '../../game/progress';
import { getStage } from '../../stages';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { LAB_STAGE } from '../../stages/lab';
import { EMPTY_BOARD } from '../../board/model';
import { explainVisible } from './explainControl';

describe('explainVisible', () => {
  const save = createInitialSave();
  it('クリアした面か全開放だけ', () => {
    expect(explainVisible(save, getStage(6))).toBe(false);
    const cleared = applyClear(save, 6, { clear: true, precision: false, cost: false }, EMPTY_BOARD).save;
    expect(explainVisible(cleared, getStage(6))).toBe(true);
    expect(explainVisible(cleared, getStage(7))).toBe(false);
    expect(explainVisible({ ...save, debugUnlockAll: true }, getStage(7))).toBe(true);
  });
  it('実験室・単元・自作・試しの面には出さない', () => {
    const all = { ...save, debugUnlockAll: true as const };
    expect(explainVisible(all, LAB_STAGE)).toBe(false);
    expect(explainVisible(all, { id: 801, lesson: true })).toBe(false);
    expect(explainVisible(all, { id: 1000, custom: true })).toBe(false);
    expect(explainVisible(all, { id: CUSTOM_PREVIEW_ID })).toBe(false);
  });
});
