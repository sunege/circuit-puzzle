// 盤の上限の検査(種類ごとの limits とまとまりごとの familyLimits。T267)。DOM には触れない。
import { CATALOG, PART_FAMILY_LABELS, familyOf } from './catalog';
import type { PartFamily } from './catalog';
import type { BoardState, PartType } from './model';

/** 固定でない部品の数が、種類ごとの上限(書いていない種類は 0)・まとまりごとの上限を超えていれば、その問題の日本語メッセージ。 */
export function limitIssues(
  board: Pick<BoardState, 'parts'>,
  limits: Partial<Record<PartType, number>>,
  familyLimits?: Partial<Record<PartFamily, number>>,
): string[] {
  const issues: string[] = [];
  const counts = new Map<PartType, number>();
  for (const part of board.parts) {
    if (!part.fixed) counts.set(part.type, (counts.get(part.type) ?? 0) + 1);
  }
  for (const [type, n] of counts) {
    const limit = limits[type] ?? 0;
    if (n > limit) issues.push(`${CATALOG[type].label}は ${limit} 個までです(いま ${n} 個)`);
  }
  if (familyLimits) {
    const byFamily = new Map<PartFamily, number>();
    for (const [type, n] of counts) {
      const f = familyOf(type);
      if (f !== null) byFamily.set(f, (byFamily.get(f) ?? 0) + n);
    }
    for (const [f, n] of byFamily) {
      const limit = familyLimits[f];
      if (limit !== undefined && n > limit) issues.push(`${PART_FAMILY_LABELS[f]}は ${limit} 個までです(いま ${n} 個)`);
    }
  }
  return issues;
}
