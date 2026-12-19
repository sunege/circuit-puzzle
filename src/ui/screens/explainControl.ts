// 解説の入口(T343): ヘッダーの「解説」の出し方と、解説(まだない面は想定解)のシートの開き方。
import type { BoardState } from '../../board/model';
import { stageExampleOpen } from '../../game/labExamples';
import type { SaveData } from '../../game/progress';
import { isCleared } from '../../game/progress';
import { explainOf } from '../../learn/explain';
import { CUSTOM_PREVIEW_ID } from '../../stages/customDraft';
import type { StageDef } from '../../stages/types';
import type { Sheet } from '../sheet';
import type { AppStore } from '../state';
import { showExplain } from './explainSheet';
import { showReference } from './reference';

export interface ExplainControlDeps {
  store: AppStore;
  stage: StageDef;
  /** シートを重ねる画面。 */
  screen: HTMLElement;
  /** ヘッダーの「解説」。 */
  button: HTMLButtonElement;
  openOverlay(make: () => Sheet): void;
  /** 「このステージに効く単元」。 */
  lessons(): HTMLElement | null;
}

export interface ExplainControl {
  /** 結果シートから開く。board は測定したボード。 */
  openFromResult(board: BoardState, onBack: () => void): void;
  /** クリアを記録したあと(「解説」を出す)。board は測定したボード。 */
  cleared(board: BoardState): void;
}

/** ヘッダーに「解説」を出すか。パズルの面だけで、クリアした面か全開放(実験室の回路例と同じ条件)。 */
export function explainVisible(save: SaveData, stage: Pick<StageDef, 'id' | 'lab' | 'lesson' | 'custom'>): boolean {
  if (stage.lab || stage.lesson || stage.custom || stage.id === CUSTOM_PREVIEW_ID) return false;
  return stageExampleOpen(save, stage.id);
}

export function createExplainControl({ store, stage, screen, button, openOverlay, lessons }: ExplainControlDeps): ExplainControl {
  let card = 0; // 読んでいたカード。画面を離れるまで覚える
  let clearedBoard: BoardState | null = null; // この画面でクリアしたときの盤
  const open = (board: BoardState | null, backLabel: string, onBack: () => void): void => {
    const explain = explainOf(stage.id);
    openOverlay(() =>
      explain
        ? showExplain(screen, { stage, explain, board, lessons: lessons(), start: card, onCard: (i) => (card = i), backLabel, onBack })
        : showReference(screen, { stage, board, backLabel, onBack }),
    );
  };
  const sync = (): void => {
    button.hidden = !explainVisible(store.getState().save, stage);
  };
  button.addEventListener('click', () => {
    const { save } = store.getState();
    const saved = isCleared(save, stage.id) ? save.stages[stage.id]?.lastBoard : undefined;
    open(clearedBoard ?? saved ?? null, '閉じる', () => {});
  });
  sync();
  return {
    openFromResult: (board, onBack) => open(board, '結果にもどる', onBack),
    cleared: (board) => {
      clearedBoard = board;
      sync();
    },
  };
}
