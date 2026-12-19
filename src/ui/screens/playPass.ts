// 合格したときの処理(クリアの記録と結果シート)。play.ts が 400 行を超えないように分けた(T104)。
import { isCleared, nextPlayableId } from '../../game/progress';
import type { BoardState } from '../../board/model';
import type { JudgeResult } from '../../judge/judge';
import type { AnswerStars } from '../../stages/blackBox';
import { allStages } from '../../stages';
import type { StageDef } from '../../stages/types';
import { nextStageId } from '../../stages/worlds';
import type { Measurement } from '../measure';
import { nextPreview } from '../partCards';
import type { Sheet } from '../sheet';
import { gotoStage, gotoStageSelect, updateSave } from '../state';
import type { AppStore } from '../state';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import { reenterLab } from './customMaker';
import { recordClear } from './playPassModel';
import { completeLessonPass, leaveLessonPass, showLessonPassBanner } from './lessonPassBanner';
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
  /** 【見本】クリアを記録したとき(ヘッダーの「解説」を出す)。 */
  onCleared(): void;
  /** 【見本】解説のシートを開く。解説のない面は false。 */
  openExplain(board: BoardState, backLabel: string, onBack: () => void): boolean;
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

/** クリアを記録して、結果シート(想定解を見る・次の面へ)を出す関数を作る。 */
export function createClearHandler({ store, stage, screen, openOverlay, onCleared, openExplain }: PassDeps): ClearHandler {
  const isLast = (stage.lab ? null : nextStageId(stage.id)) === null;
  const preview = stage.id === CUSTOM_PREVIEW_ID; // 問題を作る途中の試し: 記録せず、問題を作る画面へ戻る(T109)
  const lesson = stage.lesson === true; // 単元の面: 記録せず、単元のカードへ戻る(T144)
  const clear = (measured: BoardState, result: JudgeResult, answer?: AnswerStats): void => {
    if (lesson) {
      // 単元の面: 結果シートは出さず「できた!」の帯にする。そのまま盤を触れる(T178)
      completeLessonPass(store, () =>
        showLessonPassBanner({
          stage,
          screen,
          onReference: () => openOverlay(() => showReference(screen, { stage, board: measured, onBack: () => {}, backLabel: 'ボードにもどる' })),
          onReturn: () => leaveLessonPass(store),
        }),
      );
      return;
    }
    let coinsEarned = 0;
    const countCleared = (): number => allStages().filter((x) => isCleared(store.getState().save, x.id)).length;
    const clearedBefore = countCleared();
    updateSave(store, (save) => {
      const recorded = recordClear(save, stage, result.stars, measured);
      coinsEarned = recorded.coinsEarned;
      return recorded.save;
    });
    onCleared();
    const goNext = stage.lab || stage.custom || lesson ? null : nextPlayableId(store.getState().save, stage.id); // 次がまだ遊べなければ「一覧へ」(T103)
    const finale = preview || stage.custom || lesson ? null : finaleText(isLast, clearedBefore, countCleared(), allStages().length);
    const onNext = (): void => {
      if (preview) reenterLab(store);
      else if (goNext === null) gotoStageSelect(store);
      else gotoStage(store, goNext);
    };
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
          onNext,
          onReference: () => {
            if (!openExplain(measured, '結果にもどる', openResult)) openOverlay(() => showReference(screen, { stage, board: measured, onBack: openResult }));
          },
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
