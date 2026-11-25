// 盤面の保存: 変わってから 500 ms まとめて書く。画面を離れるときとページを閉じるときは即座に書く。
import type { BoardState } from '../../board/model';
import { saveBoardNow } from '../state';
import type { AppStore } from '../state';

const BOARD_SAVE_MS = 500;

export interface BoardSaver {
  schedule(board: BoardState): void;
  /** 書き残しがあれば今書いて、ページを閉じるときの監視をやめる。 */
  destroy(): void;
}

export function createBoardSaver(store: AppStore, stageId: number): BoardSaver {
  let timer = 0;
  let pending: BoardState | null = null;
  const flush = (): void => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
    if (!pending) return;
    const b = pending;
    pending = null;
    saveBoardNow(store, stageId, b);
  };
  window.addEventListener('pagehide', flush);
  return {
    schedule(board) {
      pending = board;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(flush, BOARD_SAVE_MS);
    },
    destroy() {
      window.removeEventListener('pagehide', flush);
      flush();
    },
  };
}
