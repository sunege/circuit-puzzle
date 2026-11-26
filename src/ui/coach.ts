import { boardToNetlist } from '../board/netlist';
import { terminalPositions } from '../board/model';
import type { BoardState, GridPoint, Marker } from '../board/model';
import { withFixedParts } from '../board/model';
import { planBlocked, planWire } from './wiring';
import type { Segment, WireAxis } from './wiring';
import { netlistContextOf } from '../stages/types';
import type { StageDef } from '../stages/types';

// はじめの案内(面 1。T63)の段階を盤面から求める純粋な関数。DOM には触れない。

export type CoachStep = 'place' | 'wire' | 'run';

/** 引いてほしい線の始点と終点(電池の端子 → OUT / GND レール)。 */
export interface CoachWire {
  from: GridPoint;
  to: GridPoint;
}

interface Hookup {
  pos: GridPoint;
  neg: GridPoint;
  /** + が OUT につながっているか。 */
  posOnOut: boolean;
  /** − が GND につながっているか。 */
  negOnGnd: boolean;
}

/** 盤の電池(固定でないもの)の端子と、つながりの状態。電池がなければ null。 */
function hookup(stage: StageDef, board: BoardState, markers: readonly Marker[]): Hookup | null {
  const battery = board.parts.find((p) => p.type === 'battery' && !p.fixed);
  if (!battery) return null;
  const terms = terminalPositions(battery);
  const pos = terms.find((t) => t.name === 'pos');
  const neg = terms.find((t) => t.name === 'neg');
  if (!pos || !neg) return null;
  const out = markers.find((m) => !m.rail && m.label !== 'GND');
  const result: Hookup = { pos: { x: pos.x, y: pos.y }, neg: { x: neg.x, y: neg.y }, posOnOut: false, negOnGnd: false };
  if (!out) return result;
  try {
    const { pointNodes, markerNodes } = boardToNetlist(withFixedParts(stage.fixedParts, board), netlistContextOf(stage));
    const nodeAt = (p: GridPoint): number | undefined => pointNodes[`${p.x},${p.y}`];
    const outNode = markerNodes[out.label];
    result.posOnOut = outNode !== 0 && nodeAt(result.pos) === outNode;
    result.negOnGnd = nodeAt(result.neg) === 0;
  } catch {
    // 値が欠けているなど。つながっていないものとして扱う
  }
  return result;
}

/**
 * 案内の段階。
 * 'place' = 電池がまだ盤にない / 'wire' = + が OUT に、− が GND に、まだつながっていない /
 * 'run' = つながったが、まだ一度も「出力」していない / null = 出力した(`ran`)。
 * 面 1 をクリア済みかどうかは呼ぶ側が見る(`stage.coach` のある面だけ案内する)。
 */
export function coachStep(stage: StageDef, board: BoardState, markers: readonly Marker[], ran = false): CoachStep | null {
  if (!stage.coach || ran) return null;
  const hook = hookup(stage, board, markers);
  if (!hook) return 'place';
  return hook.posOnOut && hook.negOnGnd ? 'run' : 'wire';
}

/** 'wire' の段階で見せる線。+ が OUT へ、つながったら − が GND レールへ。見せるものがなければ null。 */
export function coachWire(stage: StageDef, board: BoardState, markers: readonly Marker[]): CoachWire | null {
  const hook = hookup(stage, board, markers);
  if (!hook) return null;
  if (!hook.posOnOut) {
    const out = markers.find((m) => !m.rail && m.label !== 'GND');
    return out ? { from: hook.pos, to: { x: out.x, y: out.y } } : null;
  }
  if (!hook.negOnGnd) return { from: hook.neg, to: { x: hook.neg.x, y: stage.ground.y } };
  return null;
}

/** 部品の本体を通らない向きを選ぶ(どちらも通るなら横が先)。 */
export function coachPlan(board: BoardState, wire: CoachWire): Segment[] {
  for (const axis of ['h', 'v'] as WireAxis[]) {
    const plan = planWire(wire.from, wire.to, axis);
    if (!planBlocked(board, plan)) return plan;
  }
  return planWire(wire.from, wire.to, 'h');
}
