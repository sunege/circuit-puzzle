// 解説の入口(T343): ヘッダーの「解説」の出し方と、解説のシートの開き方。解説のない自作の問題だけは、結果シートから想定解を開く(T362)。
import type { BoardState } from '../../board/model';
import { stageExampleOpen } from '../../game/labExamples';
import type { SaveData } from '../../game/progress';
import { isCleared } from '../../game/progress';
import { explainOf, loadExplains } from '../../learn/explain';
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

/** 解説のある面か(実験室・単元・自作・試しにはない)。クリアしたかは問わない。 */
function hasExplain(stage: Pick<StageDef, 'id' | 'lab' | 'lesson' | 'custom'>): boolean {
  return !(stage.lab || stage.lesson || stage.custom || stage.id === CUSTOM_PREVIEW_ID);
}

export function createExplainControl({ store, stage, screen, button, openOverlay, lessons }: ExplainControlDeps): ExplainControl {
  let card = 0; // 読んでいたカード。画面を離れるまで覚える
  let clearedBoard: BoardState | null = null; // この画面でクリアしたときの盤
  const open = (explain: ExplainDef, board: BoardState | null, backLabel: string, onBack: () => void): void =>
    openOverlay(() => showExplain(screen, { stage, explain, board, lessons: lessons(), start: card, onCard: (i) => (card = i), backLabel, onBack }));
  const sync = (): void => {
    button.hidden = !explainVisible(store.getState().save, stage);
  };
  // 面に入ったら、そのワールドの解説を読んでおく(T364)。失敗しても遊べる。「解説」を押したときにもう一度読む
  const load = (): Promise<boolean> =>
    loadExplains(stage.id).then(
      () => true,
      (e: unknown) => {
        console.error('解説を読めません', e);
        return false;
      },
    );
  if (hasExplain(stage)) void load();
  button.addEventListener('click', () => {
    const { save } = store.getState();
    const saved = isCleared(save, stage.id) ? save.stages[stage.id]?.lastBoard : undefined;
    const board = clearedBoard ?? saved ?? null;
    void load().then(() => {
      if (!screen.isConnected) return; // 待つ間に画面を離れた
      const explain = explainOf(stage.id);
      if (explain) open(explain, board, '閉じる', () => {});
      else openOverlay(() => showReference(screen, { stage, board, onBack: () => {}, backLabel: '閉じる' })); // 読めなかったときは想定解のシート
    });
  });
  sync();
  return {
    openFromResult: (board, onBack) => {
      const explain = explainOf(stage.id);
      if (explain) open(explain, board, '結果にもどる', onBack);
      else openOverlay(() => showReference(screen, { stage, board, onBack })); // 自作の問題と、作る途中の試し。解説を読めていないときも
    },
    cleared: (board) => {
      clearedBoard = board;
      sync();
    },
  };
}
