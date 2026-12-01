// 「動かす」カードの盤と読み値(T141)。
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import type { StageDef } from '../stages/types';
import { readProbe } from '../sim/probe';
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
  if (opt.remove) return { ...board, parts: board.parts.filter((p) => p.id !== card.part) };
  return { ...board, parts: board.parts.map((p) => (p.id === card.part ? { ...p, value: opt.value } : p)) };
}

function three(x: number): string {
  return x.toPrecision(3);
}

export function currentText(amps: number): string {
  if (Math.abs(amps) < 1e-6) return '0 mA';
  if (Math.abs(amps) >= 1) return `${three(amps)} A`;
  return `${three(amps * 1000)} mA`;
}

export function voltageText(volts: number): string {
  return Math.abs(volts) < 1e-3 ? '0 V' : `${three(volts)} V`;
}

export function tweakReadings(stage: StageDef, card: TweakCard, board: BoardState): TweakResult {
  const ev = evaluateBoard(stage, board);
  if (ev.issues.length > 0 || !ev.sim) throw new Error(`単元の面 ${stage.id} の盤が不正です: ${ev.issues.join(' / ')}`);
  const sim = ev.sim;
  const readings = ev.probes.map((p, i) => {
    const series = readProbe(sim, p);
    const last = series[series.length - 1] ?? 0;
    return { label: ev.probeLabels[i] ?? '', text: p.kind === 'current' ? currentText(last) : voltageText(last) };
  });
  const heat = ev.burned.some((b) => b.partId === card.part) ? 'burned' : ev.hot.some((h) => h.partId === card.part) ? 'hot' : 'ok';
  return { readings, heat };
}
