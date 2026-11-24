// ゲート 3: 初期データから、報酬だけで面 1〜10 を想定解でクリアできる(DOM なし)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { PartType } from '../board/model';
import { applyClear, buy, canPlay, createInitialSave, enterStage, isCleared, placeableCount } from '../game/progress';
import type { SaveData, StageStars } from '../game/progress';
import { evaluateBoard } from '../stages/evaluate';
import { allStages } from '../stages';

type StarPolicy = (earned: StageStars) => StageStars;

interface Playthrough {
  save: SaveData;
  bought: Partial<Record<PartType, number>>; // 買った数
  shortage: Partial<Record<PartType, number>>; // 想定解に足りなかった数(型ごとの合計)
}

/** 面 1〜10 を順に、想定解でクリアしていく。足りない素子はその場でショップで買う。 */
function playAll(policy: StarPolicy): Playthrough {
  let save = createInitialSave();
  const bought: Partial<Record<PartType, number>> = {};
  const shortage: Partial<Record<PartType, number>> = {};

  for (const stage of allStages()) {
    expect(canPlay(save, stage.id), `面 ${stage.id} に入れる`).toBe(true);
    save = enterStage(save, stage).save;

    // 想定解に必要な個数(固定部品は数えない)
    const need: Partial<Record<PartType, number>> = {};
    for (const p of stage.reference.parts) if (!p.fixed) need[p.type] = (need[p.type] ?? 0) + 1;

    for (const [type, n] of Object.entries(need) as [PartType, number][]) {
      const missing = n - placeableCount(save, stage, type, 0);
      for (let i = 0; i < missing; i++) {
        // コインが足りなければ buy が例外を投げ、テストが失敗する
        save = buy(save, type);
        bought[type] = (bought[type] ?? 0) + 1;
        shortage[type] = (shortage[type] ?? 0) + 1;
      }
      expect(placeableCount(save, stage, type, 0), `面 ${stage.id}: ${type} が置ける`).toBeGreaterThanOrEqual(n);
    }

    const board = withFixedParts(stage.fixedParts, stage.reference);
    const ev = evaluateBoard(stage, board);
    expect(ev.issues, `面 ${stage.id} の issues`).toEqual([]);
    expect(ev.judge?.passed, `面 ${stage.id} がクリアできる`).toBe(true);
    if (!ev.judge) throw new Error('judge がありません');

    save = applyClear(save, stage.id, policy(ev.judge.stars), board).save;
    expect(isCleared(save, stage.id)).toBe(true);
  }
  return { save, bought, shortage };
}

describe('ゲート 3: 報酬だけで面 1〜10 を通しでクリアする', () => {
  it('星を全部取る進行: 全面クリア、コイン 0 以上、不要な購入なし', () => {
    const { save, bought, shortage } = playAll((earned) => earned);
    expect(allStages()).toHaveLength(10);
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(bought).toEqual(shortage); // 買った数 = 足りなかった数
  });

  it('クリアの星 1 つ分の報酬しか入らない進行でも詰まらない', () => {
    const { save, bought, shortage } = playAll(() => ({ clear: true, precision: false, cost: false }));
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(bought).toEqual(shortage);
  });
});
