import { validateBoard, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { judge } from '../judge/judge';
import type { JudgeResult } from '../judge/judge';
import type { Probe } from '../sim/probe';
import { simulate } from '../sim/transient';
import type { SimResult } from '../sim/types';
import { boardCost } from './cost';
import { getTarget } from './target';
import { constraintsOf } from './types';
import type { StageDef } from './types';

export interface Evaluation {
  issues: string[]; // 検証エラー(範囲外・上限超え・許されない値など)。空でなければ sim/judge は null
  sim: SimResult | null;
  judge: JudgeResult | null;
  probes: Probe[];
  playerCost: number;
}

/** 盤面(固定部品込み)を検証 → ネットリスト → シミュレーション → 判定する。UI もテストもこれを使う。 */
export function evaluateBoard(stage: StageDef, board: BoardState): Evaluation {
  const full = withFixedParts(stage.fixedParts, board); // 固定部品が欠けていても評価できるようにする
  const playerCost = boardCost(full);
  const issues = validateBoard(full, constraintsOf(stage));
  if (issues.length > 0) return { issues, sim: null, judge: null, probes: [], playerCost };

  const { netlist, probes } = boardToNetlist(full, stage);
  const sim = simulate(netlist, { duration: stage.durationS });
  const result = judge({ spec: stage.judge, target: getTarget(stage), result: sim, probes, playerCost });
  return { issues, sim, judge: result, probes, playerCost };
}
