import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../../board/model';
import { applyClear, createInitialSave, nextPlayableId } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { allStages, getStage } from '../../stages';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { LAB_STAGE } from '../../stages/lab';
import { nextStageId } from '../../stages/worlds';
import { nextStageTarget } from './nextStageButton';

const clear = (save: SaveData, id: number): SaveData => applyClear(save, id, { clear: true, precision: false, cost: false }, EMPTY_BOARD).save;

describe('nextStageTarget', () => {
  const save = createInitialSave();
  it('クリアした面だけ。行き先は結果シートの「次のステージへ」と同じ', () => {
    expect(nextStageTarget(save, getStage(1))).toBeNull();
    const cleared = clear(save, 1);
    expect(nextStageTarget(cleared, getStage(1))).toBe(nextStageId(1));
    expect(nextStageTarget(cleared, getStage(1))).toBe(nextPlayableId(cleared, 1));
  });
  it('全開放でも、クリアしていない面には出さない', () => {
    expect(nextStageTarget({ ...save, debugUnlockAll: true }, getStage(1))).toBeNull();
  });
  it('最後の面と、次がまだ遊べない面には出さない', () => {
    const last = allStages().find((x) => nextStageId(x.id) === null);
    expect(last).toBeDefined();
    if (last) expect(nextStageTarget({ ...clear(save, last.id), debugUnlockAll: true }, last)).toBeNull();
    const locked = allStages().find((x) => nextStageId(x.id) !== null && nextPlayableId(clear(save, x.id), x.id) === null);
    if (locked) expect(nextStageTarget(clear(save, locked.id), locked)).toBeNull();
  });
  it('実験室・単元・自作・試しの面には出さない', () => {
    const all = { ...save, debugUnlockAll: true as const };
    expect(nextStageTarget(all, LAB_STAGE)).toBeNull();
    for (const stage of [{ id: 1, lesson: true as const }, { id: 1, custom: true as const }]) expect(nextStageTarget(clear(all, 1), stage)).toBeNull();
    expect(nextStageTarget(clear(all, CUSTOM_PREVIEW_ID), { id: CUSTOM_PREVIEW_ID })).toBeNull();
  });
});
