// 自作の問題(T108): 実験室の盤面から「この波形を作れ」という面を作る。純粋ロジック。
import type { BoardState, Marker, PartType, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import type { Evaluation } from './evaluate';
import { labStageFor } from './lab';
import type { LabSettings } from './lab';
import { activeProbes, stageMarkers } from './types';
import type { SlotDef, StageDef } from './types';
import { validateStage } from './validate';

/** 遊ぶときの id の始まり(読み込んだ順に 1000, 1001, …)。 */
export const CUSTOM_STAGE_ID_BASE = 1000;
/** 選べる許す誤差。 */
export const CUSTOM_TOLERANCES: readonly number[] = [0.05, 0.1];
/** ヒントの最大数。 */
export const CUSTOM_HINTS_MAX = 3;
/** 「同じ種類は何個でも」の上限。 */
export const CUSTOM_SAME_TYPE_LIMIT = 99;
/** ヒントを 1 つも書かなかったときのヒント(StageDef は 1 つ以上必要)。 */
export const CUSTOM_DEFAULT_HINT = '目標の波形をよく見て、部品を置いて線でつなぎ、「出力」で比べてみよう。';

/** 遊ぶときの id(T110 が `setDynamicStage` で登録する)。 */
export function customStageId(index: number): number {
  return CUSTOM_STAGE_ID_BASE + index;
}

/** `customStageId` の逆(自作の問題の id でなければ null)。 */
export function customIndexOf(stageId: number): number | null {
  return stageId >= CUSTOM_STAGE_ID_BASE ? stageId - CUSTOM_STAGE_ID_BASE : null;
}

export interface CustomStageInput {
  settings: LabSettings;
  /** 実験室の盤面 */
  board: BoardState;
  /** プレイヤーが置く部品(実験室の盤面の id) */
  removed: string[];
  /** blank = 残す部品だけ固定(配線も想定解)、fill = 配線も固定して外した部品の場所を置き場所の印に */
  mode: 'blank' | 'fill';
  title: string;
  goal: string;
  /** 0.05 か 0.1 */
  tolerance: number;
  fromS?: number;
  /** true なら外した種類の上限を 99 にする */
  sameTypeUnlimited: boolean;
  /** 0〜3 個(空の文字は捨てる) */
  hints: string[];
}

const plainPart = (p: PlacedPart, id: string, fixed: boolean): PlacedPart => {
  const { fixed: _f, ...rest } = p;
  void _f;
  return fixed ? { ...rest, id, fixed: true } : { ...rest, id };
};

const plainWire = (w: Wire, id: string, fixed: boolean): Wire => (fixed ? { id, from: { ...w.from }, to: { ...w.to }, fixed: true } : { id, from: { ...w.from }, to: { ...w.to } });

/** 実験室の盤面から面を作る(検証つき)。だめなら日本語の理由。 */
export function customStageFromLab(input: CustomStageInput): { stage: StageDef } | { error: string } {
  const title = input.title.trim();
  if (title === '') return { error: '題を入れてください' };
  if (!CUSTOM_TOLERANCES.includes(input.tolerance)) return { error: '許す誤差は 5% か 10% です' };
  const hints = input.hints.map((t) => t.trim()).filter((t) => t !== '');
  if (hints.length > CUSTOM_HINTS_MAX) return { error: `ヒントは ${CUSTOM_HINTS_MAX} つまでです` };

  const removedIds = new Set(input.removed);
  const kept = input.board.parts.filter((p) => !removedIds.has(p.id));
  const removed = input.board.parts.filter((p) => removedIds.has(p.id));
  if (removed.length === 0) return { error: 'プレイヤーが置く部品を 1 つ以上選んでください' };
  // 電池・信号源は他の部品と一緒なら外してよいが、それだけは不可(T108 の決定)
  if (removed.every((p) => p.type === 'battery' || p.type === 'acSource')) return { error: '電池・信号源だけを外すことはできません' };

  const { noise: _noise, ...settings } = input.settings; // 自作の問題は熱雑音なし(T139)
  const lab = labStageFor(settings);
  const markers: Marker[] = stageMarkers(lab, input.board)
    .filter((m) => !m.rail)
    .map((m) => ({ label: m.label, x: m.x, y: m.y }));
  const limits: Partial<Record<PartType, number>> = {};
  for (const p of removed) limits[p.type] = input.sameTypeUnlimited ? CUSTOM_SAME_TYPE_LIMIT : (limits[p.type] ?? 0) + 1;

  const refParts = removed.map((p, i) => plainPart(p, `p${i + 1}`, false));
  const fill = input.mode === 'fill';
  const raw: Record<string, unknown> = {
    id: 0,
    custom: true,
    title,
    goal: input.goal.trim() || '目標の波形と同じ出力を作ろう',
    durationS: lab.durationS,
    dtS: lab.dtS,
    judge: input.fromS === undefined ? { type: 'waveform', tolerance: input.tolerance } : { type: 'waveform', tolerance: input.tolerance, fromS: input.fromS },
    board: { ...lab.board },
    markers,
    ground: { ...lab.ground },
    fixedParts: kept.map((p, i) => plainPart(p, `f${i + 1}`, true)),
    probes: activeProbes(lab, input.board).map((p) => ({ ...p })),
    limits,
    allowedValues: lab.allowedValues,
    hints: hints.length > 0 ? hints : [CUSTOM_DEFAULT_HINT],
    circuitName: title,
    reference: { parts: refParts, wires: fill ? [] : input.board.wires.map((w, i) => plainWire(w, `w${i + 1}`, false)) },
  };
  if (fill) {
    raw.fixedWires = input.board.wires.map((w, i) => plainWire(w, `fw${i + 1}`, true));
    raw.slots = removed.map((p): SlotDef => ({ type: p.type, x: p.x, y: p.y, rot: p.rot }));
  }

  let stage: StageDef;
  try {
    stage = validateStage(raw);
  } catch (e) {
    return { error: `問題を作れません: ${e instanceof Error ? e.message : String(e)}` };
  }
  const problem = checkCustomStage(stage);
  return problem ? { error: problem } : { stage };
}

/**
 * 自作の問題として遊べるか(作るときと、ファイル・URL から読むときに使う)。問題なければ null。
 * 想定解がショート・警告なしで自分の判定に合格し、焼けず、何も置かない盤(固定だけ)では合格しないこと。
 */
export function checkCustomStage(stage: StageDef): string | null {
  let ref: Evaluation;
  try {
    ref = evaluateBoard(stage, stage.reference);
  } catch (e) {
    return `想定解の回路を解けません: ${e instanceof Error ? e.message : String(e)}`;
  }
  if (ref.issues.length > 0) return `想定解の回路が正しくありません: ${ref.issues[0]}`;
  if (ref.judge?.short) return '想定解の回路がショートしています';
  const warning = ref.sim?.warnings[0];
  if (warning !== undefined) return `想定解の回路が正しく解けません(${warning})`;
  if (ref.burned.length > 0) return '想定解の回路で部品が焼けます';
  if (!ref.judge?.passed) return '想定解の回路が目標に合格しません';
  const empty = evaluateBoard(stage, { parts: [], wires: [] });
  if (empty.judge?.passed) return '部品を置かなくても目標と同じになります';
  return null;
}
