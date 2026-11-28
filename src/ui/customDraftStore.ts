// 問題を作る状態(T109)。実験室にいる間だけ覚える(セーブしない)。試しに遊んで戻っても残る。
import type { BoardState } from '../board/model';
import { newDraft } from '../stages/customDraft';
import type { CustomDraft } from '../stages/customDraft';
import type { LabSettings } from '../stages/lab';

let draft: CustomDraft | null = null;

/** 作っている最中の下書き(作っていなければ null)。 */
export const currentDraft = (): CustomDraft | null => draft;

export function startDraft(settings: LabSettings, board: BoardState): void {
  draft = newDraft(settings, board);
}

export function endDraft(): void {
  draft = null;
}
