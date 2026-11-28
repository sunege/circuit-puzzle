// 合格したときの処理(クリアの記録と結果シート)。play.ts が 400 行を超えないように分けた(T104)。
import { applyClear, isCleared, nextPlayableId } from '../../game/progress';
import { allStages } from '../../stages';
import type { StageDef } from '../../stages/types';
import { nextStageId } from '../../stages/worlds';
import type { Measurement } from '../measure';
import { nextPreview } from '../partCards';
import type { Sheet } from '../sheet';
import { gotoShop, gotoStage, gotoStageSelect, updateSave } from '../state';
import type { AppStore } from '../state';
import { showReference } from './reference';
import { finaleText, showResult } from './result';

export interface PassDeps {
  store: AppStore;
  stage: StageDef;
  /** シートを重ねる画面。 */
  screen: HTMLElement;
  /** 今のシートを閉じて、新しいシートを出す。 */
  openOverlay(make: () => Sheet): void;
}

/** 測定が合格したときに呼ぶ関数を作る。クリアを記録して、結果シート(想定解を見る・次の面へ・ショップ)を出す。 */
export function createPassHandler({ store, stage, screen, openOverlay }: PassDeps): (m: Measurement) => void {
  const isLast = (stage.lab ? null : nextStageId(stage.id)) === null;
  return ({ board: measured, evaluation }) => {
    const result = evaluation.judge;
    if (!result) return;
    let coinsEarned = 0;
    const countCleared = (): number => allStages().filter((x) => isCleared(store.getState().save, x.id)).length;
    const clearedBefore = countCleared();
    updateSave(store, (save) => {
      const applied = applyClear(save, stage.id, result.stars, measured);
      coinsEarned = applied.coinsEarned;
      return applied.save;
    });
    const goNext = stage.lab ? null : nextPlayableId(store.getState().save, stage.id); // 次がまだ遊べなければ「一覧へ」(T103)
    const finale = finaleText(isLast, clearedBefore, countCleared(), allStages().length);
    const openResult = (): void =>
      openOverlay(() =>
        showResult(screen, {
          stage,
          result,
          isLast: goNext === null,
          finale,
          next: goNext === null ? null : nextPreview(stage.id),
          coinsEarned,
          onNext: () => (goNext === null ? gotoStageSelect(store) : gotoStage(store, goNext)),
          onShop: () => gotoShop(store, stage.id),
          onReference: () => openOverlay(() => showReference(screen, { stage, board: measured, onBack: openResult })),
        }),
      );
    openResult();
  };
}
