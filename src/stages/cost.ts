import type { BoardState } from '../board/model';
import { PRICES } from '../game/economy';

const priceOf = (type: string): number => (PRICES as Partial<Record<string, number>>)[type] ?? 0;

/**
 * 盤面の合計コイン。固定部品と値段のない部品は数えない。
 * ただし新品に交換した固定部品(`repaired`。T104)はその値段を足す(故障の面ではこれがコストになる)。
 */
export function boardCost(board: BoardState): number {
  let sum = 0;
  for (const p of board.parts) {
    if (p.fixed && !board.repaired?.includes(p.id)) continue;
    sum += priceOf(p.type);
  }
  return sum;
}
