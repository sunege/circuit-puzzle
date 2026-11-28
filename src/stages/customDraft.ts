// 問題を作る画面(T109)の下書き。純粋ロジック(外す部品の切り替え・既定の文・入力への変換)。
import type { BoardState } from '../board/model';
import { customStageFromLab, CUSTOM_HINTS_MAX, CUSTOM_TOLERANCES } from './custom';
import type { CustomStageInput } from './custom';
import { labStageFor } from './lab';
import type { LabSettings } from './lab';
import { activeProbes } from './types';
import type { StageDef } from './types';

/** 題の最大文字数。 */
export const CUSTOM_TITLE_MAX = 20;
/** 試しに遊ぶときの面の id(セーブには入れない)。 */
export const CUSTOM_PREVIEW_ID = 999;

export interface CustomDraft {
  /** プレイヤーが置く部品(実験室の盤面の id) */
  removed: string[];
  title: string;
  goal: string;
  mode: 'blank' | 'fill';
  sameTypeUnlimited: boolean;
  tolerance: number;
  /** true なら判定を観測時間の半分から始める */
  half: boolean;
  /** 常に CUSTOM_HINTS_MAX 行 */
  hints: string[];
}

/** 既定で外す部品: 電池・信号源以外すべて。 */
export function defaultRemoved(board: BoardState): string[] {
  return board.parts.filter((p) => p.type !== 'battery' && p.type !== 'acSource').map((p) => p.id);
}

/** 外す・残すを切り替える(盤にない id は無視して捨てる)。盤の部品の並びで返す。 */
export function toggleRemoved(board: BoardState, removed: readonly string[], id: string): string[] {
  const next = new Set(removed);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return board.parts.filter((p) => next.has(p.id)).map((p) => p.id);
}

/** 目標の文の既定。測定点が 2 つ以上なら「OUT1・OUT2 の…」。 */
export function defaultGoal(labels: readonly string[]): string {
  const names = labels.length > 0 ? labels.join('・') : 'OUT1';
  return `${names} の波形を目標に合わせよう`;
}

/** 今の実験室の測定点の名前(消した測定点は除く)。 */
export function probeLabels(settings: LabSettings, board: BoardState): string[] {
  return activeProbes(labStageFor(settings), board).flatMap((p) => (p.kind === 'voltage' ? [p.marker] : []));
}

export function newDraft(settings: LabSettings, board: BoardState): CustomDraft {
  return {
    removed: defaultRemoved(board),
    title: '',
    goal: defaultGoal(probeLabels(settings, board)),
    mode: 'blank',
    sameTypeUnlimited: false,
    tolerance: CUSTOM_TOLERANCES[0],
    half: false,
    hints: Array.from({ length: CUSTOM_HINTS_MAX }, () => ''),
  };
}

/** 下書きと実験室の盤面から面を作る(検証つき)。 */
export function stageFromDraft(draft: CustomDraft, settings: LabSettings, board: BoardState): { stage: StageDef } | { error: string } {
  const title = draft.title.trim();
  if ([...title].length > CUSTOM_TITLE_MAX) return { error: `題は ${CUSTOM_TITLE_MAX} 文字までです` };
  const input: CustomStageInput = {
    settings,
    board,
    removed: draft.removed,
    mode: draft.mode,
    title,
    goal: draft.goal.trim() || defaultGoal(probeLabels(settings, board)),
    tolerance: draft.tolerance,
    sameTypeUnlimited: draft.sameTypeUnlimited,
    hints: draft.hints,
  };
  if (draft.half) input.fromS = settings.durationS / 2;
  return customStageFromLab(input);
}
