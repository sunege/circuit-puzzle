import { canRedo, canUndo } from '../../board/history';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { toolButton } from '../toolIcons';
import { SHORTCUTS } from './playKeys';
import { isFaultStage } from '../../stages/fault';
import type { StageDef } from '../../stages/types';
import { clearAll, redoBoard, resetFaultRepairs, undoBoard } from '../state';
import type { AppStore } from '../state';

export interface HistoryButtons {
  /** 履歴の状態をボタンの有効・無効に反映する。 */
  sync(): void;
  /** 全消去の確認ダイアログが開いているか。 */
  confirming(): boolean;
}

/** 盤の下端に置く 元に戻す・やり直す・全消去(故障の面は「最初から」だけ。T245)のボタン。 */
export function createHistoryButtons(fault: boolean) {
  const undo = toolButton('board-undo', 'view', 'undo', '戻す', { 'aria-label': '元に戻す', title: `元に戻す (${SHORTCUTS.undo})` });
  const redo = toolButton('board-redo', 'view', 'redo', 'やり直す', { 'aria-label': 'やり直す', title: `やり直す (${SHORTCUTS.redo})` });
  const clear = fault
    ? toolButton('board-clear', 'view', 'restart', '最初から', { 'aria-label': '最初から', title: '交換をすべて元に戻して最初からやり直す' })
    : toolButton('board-clear', 'view', 'trash', '全消去', { 'aria-label': '全消去', title: '全消去' });
  if (fault) undo.hidden = redo.hidden = true;
  const group = h('span', { class: 'tool-group history-group' }, undo, redo, clear);
  return { group, undo, redo, clear };
}

/** 元に戻す・やり直す・全消去(故障の面は「最初から」)のボタンをつなぐ。 */
export function attachHistoryButtons(
  screen: HTMLElement,
  store: AppStore,
  stage: StageDef,
  els: { undo: HTMLButtonElement; redo: HTMLButtonElement; clear: HTMLButtonElement },
): HistoryButtons {
  const sync = (): void => {
    const history = store.getState().play?.history;
    els.undo.disabled = !history || !canUndo(history);
    els.redo.disabled = !history || !canRedo(history);
  };
  sync();
  const fault = isFaultStage(stage); // 故障の面は履歴を使わない(戻すと交換の回数まで戻るため)。全消去は「最初から」(T245)
  els.undo.addEventListener('click', () => undoBoard(store));
  els.redo.addEventListener('click', () => redoBoard(store));
  let confirming = false;
  els.clear.addEventListener('click', () => {
    if (confirming) return;
    confirming = true;
    void confirmDialog(screen, fault ? '交換した部品をすべて元に戻し、交換できる回数も戻します。' : '固定部品以外をすべて消します。元に戻すで復元できます。', fault ? '最初から' : '全消去')
      .then((ok) => {
        if (ok) (fault ? resetFaultRepairs : clearAll)(store);
      })
      .finally(() => {
        confirming = false;
      });
  });
  return { sync, confirming: () => confirming };
}
