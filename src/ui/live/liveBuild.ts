// 盤から「その場で鳴らす」計算の材料を作る(T284): netlist と、音にする節点(liveTap)。純粋。
import { validateBoard } from '../../board/model';
import type { BoardState } from '../../board/model';
import { boardToNetlist } from '../../board/netlist';
import type { Netlist } from '../../sim/types';
import { constraintsOf, measuredProbes, netlistContextOf, withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import type { LiveTap } from './liveEngine';
import { liveTap } from './liveTap';

export interface LiveBuild {
  netlist: Netlist;
  tap: LiveTap;
}

/**
 * 盤(固定部品込み)を netlist にして、音にする節点を決める。
 * 盤に誤りがあるとき(検証エラー・GND がない)は 'invalid'、スピーカーも測定点 1 もないときは 'noTap'。
 */
export function buildLive(board: BoardState, stage: StageDef): LiveBuild | 'invalid' | 'noTap' {
  const full = withStageFixtures(stage, board);
  if (validateBoard(full, constraintsOf(stage)).length > 0) return 'invalid';
  try {
    const built = boardToNetlist(full, netlistContextOf(stage, full));
    const tap = liveTap(full, { pointNodes: built.pointNodes, probes: built.probes, probeLabels: measuredProbes(stage, full).map((p) => p.label) });
    return tap ? { netlist: built.netlist, tap } : 'noTap';
  } catch {
    return 'invalid';
  }
}
