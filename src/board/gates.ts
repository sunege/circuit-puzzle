import type { GateOp, SimResult } from '../sim/types';
import { isLatchType } from './latches';
import type { BoardState, PartType } from './model';

/** 論理ゲートの部品(T116・T121)。形はオペアンプと同じ: 入力 a (0,−1)・b (0,1)、出力 y (3,0)。NOT だけ入力 a (0,0) の 1 本。 */
export type GatePartType = 'gateAnd' | 'gateOr' | 'gateNot' | 'gateNand' | 'gateNor' | 'gateXor';

/** 部品の種類 → シミュレータのゲートの op */
export const GATE_OPS: Readonly<Record<GatePartType, GateOp>> = {
  gateAnd: 'and',
  gateOr: 'or',
  gateNot: 'not',
  gateNand: 'nand',
  gateNor: 'nor',
  gateXor: 'xor',
};

export function isGateType(type: PartType): type is GatePartType {
  return Object.hasOwn(GATE_OPS, type);
}

export const GATE_RING_WARNING = 'ゲートが輪になって決まりません(反転が奇数個の輪は揺れ続けます)';

/**
 * 盤にゲートかラッチ(T382)があり、シミュレーションの状態が収束しなかった(`devices did not converge`)ときの盤の上端の警告。
 * ほかの素子だけの盤・収束した盤・計算していない盤は null。
 */
export function gateRingWarning(board: BoardState, sim: Pick<SimResult, 'warnings'> | null): string | null {
  if (!sim || !sim.warnings.some((w) => w.startsWith('devices did not converge'))) return null;
  return board.parts.some((p) => isGateType(p.type) || isLatchType(p.type)) ? GATE_RING_WARNING : null;
}
