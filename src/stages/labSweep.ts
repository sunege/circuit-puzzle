// 実験室: 周波数特性(ボード線図)の計算の入口(T131)。純粋。
import { validateBoard } from '../board/model';
import type { BoardState, PlacedPart } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import type { Probe } from '../sim/probe';
import { responseAt, sweepFrequencies } from '../sim/sweep';
import type { ResponsePoint } from '../sim/sweep';
import type { Netlist } from '../sim/types';
import { LAB_DEFAULT_SOURCE } from './lab';
import { activeProbes, constraintsOf, netlistContextOf, withStageFixtures } from './types';
import type { StageDef } from './types';

/** 周波数の範囲(「表示」の「範囲」。既定は 1)。 */
export const SWEEP_RANGES: readonly { fMin: number; fMax: number; label: string }[] = [
  { fMin: 1, fMax: 1000, label: '1 Hz〜1 kHz' },
  { fMin: 10, fMax: 10000, label: '10 Hz〜10 kHz' },
  { fMin: 100, fMax: 100000, label: '100 Hz〜100 kHz' },
];
export const DEFAULT_SWEEP_RANGE = 1;

/** 盤の信号源(acSource)を部品の並びの順に。「信号源 1」「信号源 2」…の元。 */
export const sweepSources = (board: BoardState): PlacedPart[] => board.parts.filter((p) => p.type === 'acSource');

/** 信号源の設定(なければ実験室の初期値)。 */
const paramsOf = (p: PlacedPart): NonNullable<PlacedPart['params']> => p.params ?? LAB_DEFAULT_SOURCE;

/** 盤面の信号源 sourceId を hz の正弦波にした盤でネットリストを作る(offset は残す。基準の振幅は元の params.amplitude)。 */
export function sweepNetlist(stage: StageDef, board: BoardState, sourceId: string, hz: number): { netlist: Netlist; probes: Probe[] } {
  const swept: BoardState = {
    ...board,
    parts: board.parts.map((p) => (p.id === sourceId && p.type === 'acSource' ? { ...p, params: { ...paramsOf(p), wave: 'sine', hz, extra: undefined, mod: undefined } } : p)),
  };
  const full = withStageFixtures(stage, swept);
  const { netlist, probes } = boardToNetlist(full, netlistContextOf(stage, full));
  return { netlist, probes: probes.slice(0, activeProbes(stage, full).length) }; // 電圧の測定点だけ(T183)
}

/** 測れない理由(盤面の検証エラー・信号源なし・測定点なし)。測れるなら null。 */
export function sweepBlocker(stage: StageDef, board: BoardState, sourceId: string | undefined): string | null {
  const full = withStageFixtures(stage, board);
  const issues = validateBoard(full, constraintsOf(stage));
  if (issues.length > 0) return issues[0];
  if (sourceId === undefined || !sweepSources(board).some((p) => p.id === sourceId)) return '信号源がありません';
  if (activeProbes(stage, full).length === 0) return '測定点がありません';
  return null;
}

/** 1 つの周波数の結果(測定点ごと)。 */
export function sweepPoint(stage: StageDef, board: BoardState, sourceId: string, hz: number): ResponsePoint[] {
  const src = board.parts.find((p) => p.id === sourceId);
  const { netlist, probes } = sweepNetlist(stage, board, sourceId, hz);
  return responseAt(netlist, probes, hz, src ? paramsOf(src).amplitude : 1);
}

/** 周波数特性の結果。probes[p] は測定点 p の周波数ごとの利得と位相(freqs と同じ並び)。 */
export interface SweepResult {
  freqs: number[];
  probes: { db: number[]; phaseDeg: number[] }[];
  /** 測定点の名前(probes と同じ並び) */
  labels: string[];
}

export const sweepFreqsOf = (range: number): number[] => {
  const r = SWEEP_RANGES[range] ?? SWEEP_RANGES[DEFAULT_SWEEP_RANGE];
  return sweepFrequencies(r.fMin, r.fMax);
};

/** 結果に 1 点足す(新しい結果を返す)。 */
export function addSweepPoint(prev: SweepResult, hz: number, points: ResponsePoint[]): SweepResult {
  return {
    freqs: [...prev.freqs, hz],
    labels: prev.labels,
    probes: points.map((pt, p) => ({ db: [...(prev.probes[p]?.db ?? []), pt.db], phaseDeg: [...(prev.probes[p]?.phaseDeg ?? []), pt.phaseDeg] })),
  };
}

export const sweepLabels = (stage: StageDef, board: BoardState): string[] => activeProbes(stage, withStageFixtures(stage, board)).map((p) => p.label);
