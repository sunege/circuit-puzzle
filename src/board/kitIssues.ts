// 部品セット(T258)を超えた部品の問題文。`validateBoard` から使う。純粋。
import { itemLabel, partItemKey } from './items';
import type { BoardState } from './model';

/** 盤上の固定でない部品を品物ごとに数え、部品セット(品物のキー → 個数)を超えたものの文を返す。 */
export function kitIssues(board: Pick<BoardState, 'parts'>, kit: Readonly<Record<string, number>>): string[] {
  const byKey = new Map<string, number>();
  for (const part of board.parts) if (!part.fixed) byKey.set(partItemKey(part), (byKey.get(partItemKey(part)) ?? 0) + 1);
  const issues: string[] = [];
  for (const [key, n] of byKey) {
    const limit = kit[key] ?? 0;
    if (n > limit) issues.push(limit === 0 ? `${itemLabel(key)} は部品セットにありません` : `${itemLabel(key)} は部品セットに ${limit} 個までです(いま ${n} 個)`);
  }
  return issues;
}
