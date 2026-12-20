// 解説の入口(T343): ヘッダーの「解説」の出し方と、解説のシートの開き方。解説のない自作の問題だけは、結果シートから想定解を開く(T362)。
import type { BoardState } from '../../board/model';
import { stageExampleOpen } from '../../game/labExamples';
import type { SaveData } from '../../game/progress';
import { isCleared } from '../../game/progress';
import { explainOf } from '../../learn/explain';
import type { ExplainDef } from '../../learn/explain';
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
  const open = (explain: ExplainDef, board: BoardState | null, backLabel: string, onBack: () => void): void =>
    openOverlay(() => showExplain(screen, { stage, explain, board, lessons: lessons(), start: card, onCard: (i) => (card = i), backLabel, onBack }));
  const sync = (): void => {
    button.hidden = !explainVisible(store.getState().save, stage);
  };
  button.addEventListener('click', () => {
    const explain = explainOf(stage.id);
    if (!explain) return; // ボタンはパズルの面だけに出る(explainVisible)。全部の面に解説がある
    const { save } = store.getState();
    const saved = isCleared(save, stage.id) ? save.stages[stage.id]?.lastBoard : undefined;
    open(explain, clearedBoard ?? saved ?? null, '閉じる', () => {});
  });
  sync();
  return {
    openFromResult: (board, onBack) => {
      const explain = explainOf(stage.id);
      if (explain) open(explain, board, '結果にもどる', onBack);
      else openOverlay(() => showReference(screen, { stage, board, onBack })); // 自作の問題と、作る途中の試し
    },
    cleared: (board) => {
      clearedBoard = board;
      sync();
    },
  };
}
