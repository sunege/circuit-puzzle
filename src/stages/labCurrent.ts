// 実験室の電流計(T183): 盤の電流計の名前と、電流の測定点。純粋。
import type { BoardState, StageProbe } from '../board/model';

/** 盤の電流計に、部品の並びの順で「電流1」「電流2」…と付けた名前(消すと詰める)。 */
export function labAmmeterNames(board: Pick<BoardState, 'parts'>): { id: string; label: string }[] {
  return board.parts.filter((p) => p.type === 'ammeter').map((p, i) => ({ id: p.id, label: `電流${i + 1}` }));
}

/**
 * 盤の電流計ごとの電流の測定点(名前の順)。`fixedPartId` は固定でない部品の id でも動く
 * (`boardToNetlist` は id を素子の id にするだけ)。向きは端子 a → b が正。
 */
export function labCurrentProbes(board: Pick<BoardState, 'parts'>): StageProbe[] {
  return labAmmeterNames(board).map((n) => ({ kind: 'current', fixedPartId: n.id, label: n.label }));
}
