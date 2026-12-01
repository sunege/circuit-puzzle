// 実験室: 拡大した区間だけを細かい刻みで計算し直す(T129)。純粋。
import type { BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { validateBoard } from '../board/model';
import { readProbe } from '../sim/probe';
import { simulate } from '../sim/transient';
import { netlistContextOf, constraintsOf, withStageFixtures } from './types';
import type { StageDef } from './types';

/** 細かく計算し直すステップ数の上限(0 から t1 まで計算する)。 */
export const LAB_REFINE_MAX_STEPS = 400000;

export interface RefinedWindow {
  times: Float64Array;
  /** probes(活きている測定点)の並び */
  series: Float64Array[];
  dt: number;
}

/** t0〜t1 の刻み。t1 が大きいほど粗くなる(上限ステップ)が、窓の幅の 1/4000 より細かくはしない。 */
export function labRefineDt(t0: number, t1: number): number {
  return Math.max(t1 / LAB_REFINE_MAX_STEPS, (t1 - t0) / 4000);
}

export function refineLabWindow(stage: StageDef, board: BoardState, t0: number, t1: number): RefinedWindow | { error: string } {
  const full = withStageFixtures(stage, board);
  const issues = validateBoard(full, constraintsOf(stage));
  if (issues.length > 0) return { error: issues[0] };
  const { netlist, probes } = boardToNetlist(full, netlistContextOf(stage, full));
  const dt = labRefineDt(t0, t1);
  const sim = simulate(netlist, { duration: t1, dt, recordFromS: t0, ...(stage.thermalNoise ? { thermalNoise: { seed: 1 } } : {}) });
  return { times: sim.times, series: probes.map((p) => readProbe(sim, p)), dt };
}
