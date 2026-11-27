import { canRedo, canUndo } from '../../board/history';
import { confirmDialog } from '../dialog';
import { clearAll, redoBoard, undoBoard } from '../state';
import type { AppStore } from '../state';

export interface HistoryButtons {
  /** 履歴の状態をボタンの有効・無効に反映する。 */
  sync(): void;
  /** 全消去の確認ダイアログが開いているか。 */
  confirming(): boolean;
}

/** 元に戻す・やり直す・全消去のボタンをつなぐ。 */
export function attachHistoryButtons(
  screen: HTMLElement,
  store: AppStore,
  els: { undo: HTMLButtonElement; redo: HTMLButtonElement; clear: HTMLButtonElement },
): HistoryButtons {
  const sync = (): void => {
    const history = store.getState().play?.history;
    els.undo.disabled = !history || !canUndo(history);
    els.redo.disabled = !history || !canRedo(history);
  };
  sync();
  els.undo.addEventListener('click', () => undoBoard(store));
  els.redo.addEventListener('click', () => redoBoard(store));
  let confirming = false;
  els.clear.addEventListener('click', () => {
    if (confirming) return;
    confirming = true;
    void confirmDialog(screen, '固定部品以外をすべて消します。元に戻すで復元できます。', '全消去')
      .then((ok) => {
        if (ok) clearAll(store);
      })
      .finally(() => {
        confirming = false;
      });
  });
  return { sync, confirming: () => confirming };
}
