// 合格したときの処理(クリアの記録と結果シート)。play.ts が 400 行を超えないように分けた(T104)。
import { applyClear, isCleared, nextPlayableId } from '../../game/progress';
import type { BoardState } from '../../board/model';
import type { JudgeResult } from '../../judge/judge';
import type { AnswerStars } from '../../stages/blackBox';
import { allStages } from '../../stages';
import type { StageDef } from '../../stages/types';
import { nextStageId } from '../../stages/worlds';
import type { Measurement } from '../measure';
import { nextPreview } from '../partCards';
import type { Sheet } from '../sheet';
import { gotoShop, gotoStage, gotoStageSelect, updateSave } from '../state';
import type { AppStore } from '../state';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { customIndexOf } from '../../stages/custom';
import { customKeyAt, recordCustomResult } from '../../game/customStages';
import { reenterLab } from './customMaker';
import { showReference } from './reference';
import { finaleText, showResult } from './result';
import type { AnswerStats } from './result';

export interface PassDeps {
  store: AppStore;
  stage: StageDef;
  /** シートを重ねる画面。 */
  screen: HTMLElement;
  /** 今のシートを閉じて、新しいシートを出す。 */
  openOverlay(make: () => Sheet): void;
}

/** ブラックボックスの面で正解したとき(T106)。stars は `answerStars` の結果。 */
export interface AnswerClear extends AnswerStats {
  stars: AnswerStars;
}

export interface ClearHandler {
  /** 測定が合格したとき(measureController の onPass)。 */
  pass(m: Measurement): void;
  /** ブラックボックスの面で正解したとき。board は今の盤面。 */
  answered(board: BoardState, answer: AnswerClear): void;
}

/** クリアを記録して、結果シート(想定解を見る・次の面へ・ショップ)を出す関数を作る。 */
export function createClearHandler({ store, stage, screen, openOverlay }: PassDeps): ClearHandler {
  const isLast = (stage.lab ? null : nextStageId(stage.id)) === null;
  const preview = stage.id === CUSTOM_PREVIEW_ID; // 問題を作る途中の試し: 記録せず、問題を作る画面へ戻る(T109)
  const customIndex = preview ? null : customIndexOf(stage.id); // 自作の問題: 星だけ SaveData.custom に残す(T110)
  const clear = (measured: BoardState, result: JudgeResult, answer?: AnswerStats): void => {
    let coinsEarned = 0;
    const countCleared = (): number => allStages().filter((x) => isCleared(store.getState().save, x.id)).length;
    const clearedBefore = countCleared();
    if (customIndex !== null) {
      updateSave(store, (save) => {
        const key = customKeyAt(save, customIndex);
        return key === null ? save : recordCustomResult(save, key, result.stars);
      });
    } else if (!preview) updateSave(store, (save) => {
      const applied = applyClear(save, stage.id, result.stars, measured);
      coinsEarned = applied.coinsEarned;
      return applied.save;
    });
    const goNext = stage.lab || stage.custom ? null : nextPlayableId(store.getState().save, stage.id); // 次がまだ遊べなければ「一覧へ」(T103)
    const finale = preview || stage.custom ? null : finaleText(isLast, clearedBefore, countCleared(), allStages().length);
    const openResult = (): void =>
      openOverlay(() =>
        showResult(screen, {
          stage,
          result,
          answer,
          isLast: goNext === null,
          finale,
          next: goNext === null ? null : nextPreview(stage.id),
          coinsEarned,
          nextLabel: preview ? '問題を作る画面へ' : undefined,
          onNext: () => (preview ? reenterLab(store) : goNext === null ? gotoStageSelect(store) : gotoStage(store, goNext)),
          onShop: () => gotoShop(store, stage.id),
          onReference: () => openOverlay(() => showReference(screen, { stage, board: measured, onBack: openResult })),
        }),
      );
    openResult();
  };
  return {
    pass: ({ board, evaluation }) => {
      if (evaluation.judge) clear(board, evaluation.judge);
    },
    answered: (board, { stars, tries, measures, budget }) =>
      clear(board, { passed: true, error: 0, perProbe: [], short: false, stars }, { tries, measures, budget }),
  };
}
