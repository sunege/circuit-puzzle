// 「動かす」カードの盤と読み値(T141)。
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import type { StageDef } from '../stages/types';
import { editParts, figureReadings } from './figure';
import type { LessonCard } from './types';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

export interface TweakResult {
  readings: { label: string; text: string }[];
  heat: 'ok' | 'hot' | 'burned';
}

/** 想定解の盤の `card.part` に、`options[index]` の値を入れる(remove なら部品を外す。配線は残す)。 */
export function tweakBoard(stage: StageDef, card: TweakCard, index: number): BoardState {
  const opt = card.options[index];
  if (!opt) throw new Error(`tweak の選択肢 ${index} はありません`);
  const board = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
  if (opt.remove) return editParts(board, [card.part]);
  if (opt.flips) return { ...board, parts: board.parts.map((p) => (p.id === card.part ? { ...p, timing: { start: 0, flips: [...(opt.flips as number[])] } } : p)) };
  const hz = opt.hz;
  if (hz !== undefined) return { ...board, parts: board.parts.map((p) => (p.id === card.part && p.params ? { ...p, params: { ...p.params, hz } } : p)) };
  const setting = opt.setting;
  if (setting !== undefined) return { ...board, parts: board.parts.map((p) => (p.id === card.part ? { ...p, setting } : p)) };
  if (opt.value === undefined) return board;
  return editParts(board, [], { [card.part]: opt.value });
}

export { currentText, voltageText } from './figure';

export function tweakReadings(stage: StageDef, card: TweakCard, board: BoardState): TweakResult {
  const ev = evaluateBoard(stage, board);
  if (ev.issues.length > 0 || !ev.sim) throw new Error(`単元の面 ${stage.id} の盤が不正です: ${ev.issues.join(' / ')}`);
  const readings = figureReadings(stage, board, ev).map(({ label, text }) => ({ label, text }));
  const heat = ev.burned.some((b) => b.partId === card.part) ? 'burned' : ev.hot.some((h) => h.partId === card.part) ? 'hot' : 'ok';
  return { readings, heat };
}
