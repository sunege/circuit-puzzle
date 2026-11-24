import type { BoardState } from '../board/model';
import { PRICES } from '../game/economy';

/** 盤面の合計コイン。固定部品と値段のない部品は数えない。 */
export function boardCost(board: BoardState): number {
  let sum = 0;
  for (const p of board.parts) {
    if (p.fixed) continue;
    sum += (PRICES as Partial<Record<string, number>>)[p.type] ?? 0;
  }
  return sum;
}
