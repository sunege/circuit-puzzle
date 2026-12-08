// 部品セット(T258。フェーズ 3.50)の純粋な計算。品物のキー → 個数。DOM には触れない。
import { CATALOG, PART_TYPES } from '../board/catalog';
import { formatValue, itemLabel, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, ValuedType } from '../board/model';

export type Kit = Readonly<Record<ItemKey, number>>;

/** 部品セットのその種類の個数の合計(なければ 0)。 */
export function kitTypeTotal(kit: Kit, type: PartType): number {
  let n = 0;
  for (const [key, count] of Object.entries(kit)) if (parseItemKey(key)?.type === type) n += count;
  return n;
}

/** 部品セットのその種類の品物のキー(値の小さい順。値のない種類は type だけ)。 */
export function kitTypeKeys(kit: Kit, type: PartType): ItemKey[] {
  return Object.keys(kit)
    .filter((k) => parseItemKey(k)?.type === type && (kit[k] ?? 0) > 0)
    .sort((a, b) => (parseItemKey(a)?.value ?? 0) - (parseItemKey(b)?.value ?? 0));
}

/** 部品セットにある、値のある種類ごとの値(`constraintsOf` の allowedValues)。 */
export function kitAllowedValues(kit: Kit): Partial<Record<ValuedType, number[]>> {
  const out: Partial<Record<ValuedType, number[]>> = {};
  for (const type of PART_TYPES) {
    if (CATALOG[type].valueKind === null) continue;
    const values = kitTypeKeys(kit, type).flatMap((k) => parseItemKey(k)?.value ?? []);
    if (values.length > 0) out[type as ValuedType] = values;
  }
  return out;
}

/** 部品セットにある種類ごとの個数の合計(`constraintsOf` の limits)。 */
export function kitLimits(kit: Kit): Partial<Record<PartType, number>> {
  const out: Partial<Record<PartType, number>> = {};
  for (const type of PART_TYPES) {
    const n = kitTypeTotal(kit, type);
    if (n > 0) out[type] = n;
  }
  return out;
}

/** 盤上の固定でない部品の、品物ごとの数。 */
export function placedByKey(board: Pick<BoardState, 'parts'>): Map<ItemKey, number> {
  const m = new Map<ItemKey, number>();
  for (const p of board.parts) {
    if (p.fixed) continue;
    const key = partItemKey(p);
    m.set(key, (m.get(key) ?? 0) + 1);
  }
  return m;
}

/** 部品セットのその品物の残り(部品セットの個数 − 盤上の固定でない同じ品物の数。下限 0。部品セットにないキーは 0)。 */
export function kitRemaining(kit: Kit, board: Pick<BoardState, 'parts'>, key: ItemKey): number {
  return Math.max(0, (kit[key] ?? 0) - (placedByKey(board).get(key) ?? 0));
}

/** 盤が部品セットを超えている品物ごとの文(超えていなければ空)。`validateBoard` と想定解の検証で使う。 */
export function kitOverflow(kit: Kit, board: Pick<BoardState, 'parts'>): { key: ItemKey; limit: number; used: number }[] {
  return [...placedByKey(board)].filter(([key, used]) => used > (kit[key] ?? 0)).map(([key, used]) => ({ key, limit: kit[key] ?? 0, used }));
}

/** 部品セットの一覧(「抵抗 10 kΩ × 2」)。種類は `CATALOG` の並び、値は小さい順。 */
export function kitLines(stage: { kit?: Kit }): string[] {
  const kit = stage.kit ?? {};
  return PART_TYPES.flatMap((type) => kitTypeKeys(kit, type).map((key) => `${itemLabel(key)} × ${kit[key]}`));
}

const SPACED_TYPES: readonly PartType[] = ['resistor', 'capacitor', 'inductor'];

/**
 * 値の離し方の検査。部品セットの抵抗・コンデンサ・コイルで、同じ種類の 2 つの値の比が 2 未満(誤差 1e-9 は許す)の組があれば、
 * その組を書いた文を返す。なければ null。電池・可変抵抗・可変コンデンサ・ツェナー・トランス・遅延は見ない。
 */
export function kitSpacingProblem(kit: Kit): string | null {
  for (const type of SPACED_TYPES) {
    const values = kitTypeKeys(kit, type).flatMap((k) => parseItemKey(k)?.value ?? []);
    for (let i = 1; i < values.length; i++) {
      if (values[i] / values[i - 1] < 2 - 1e-9) {
        return `${CATALOG[type].label}の ${formatValue(type, values[i - 1])} と ${formatValue(type, values[i])} は近すぎます(2 倍以上離してください)`;
      }
    }
  }
  return null;
}
