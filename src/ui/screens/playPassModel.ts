// 合格したときの記録の分け方(純粋。T144 で playPass.ts から切り出した)。
import { applyClear } from '../../game/progress';
import type { SaveData, StageStars } from '../../game/progress';
import type { BoardState } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { customIndexOf } from '../../stages/custom';
import { customKeyAt, recordCustomResult } from '../../game/customStages';

/**
 * 合格を進行データに記録する。
 * ふつうの面・実験室はクリアと星・コイン(`applyClear`)、自作の問題は星だけ(T110)、
 * 問題を作る途中の試し(T109)と単元の面(T144)は何も記録しない。
 */
export function recordClear(save: SaveData, stage: StageDef, stars: StageStars, measured: BoardState): { save: SaveData; coinsEarned: number } {
  if (stage.id === CUSTOM_PREVIEW_ID || stage.lesson) return { save, coinsEarned: 0 };
  const customIndex = customIndexOf(stage.id);
  if (customIndex !== null) {
    const key = customKeyAt(save, customIndex);
    return { save: key === null ? save : recordCustomResult(save, key, stars), coinsEarned: 0 };
  }
  return applyClear(save, stage.id, stars, measured);
}
