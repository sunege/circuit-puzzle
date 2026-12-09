// 部品セット(T258・T264。フェーズ 3.50)の純粋な計算。種類ごとの「数 + 使える値」。DOM には触れない。
import { CATALOG, PART_TYPES } from '../board/catalog';
import { formatValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, ValuedType } from '../board/model';

/** 部品セットの 1 種類。count はその種類を置ける数。値のある種類は values(小さい順・重複なし)が必須、値のない種類は書かない。 */
export interface KitEntry {
  count: number;
  values?: number[];
}

export type Kit = Readonly<Partial<Record<PartType, KitEntry>>>;

/** 部品セットのその種類の数(なければ 0)。 */
export function kitTypeTotal(kit: Kit, type: PartType): number {
  return kit[type]?.count ?? 0;
}

/** 部品セットのその種類の使える値(小さい順。値のない種類・ない種類は空)。 */
export function kitTypeValues(kit: Kit, type: PartType): number[] {
  return [...(kit[type]?.values ?? [])].sort((a, b) => a - b);
}

/** 部品セットのその種類の品物のキー(値の小さい順。値のない種類は type だけ。ない種類は空)。 */
export function kitTypeKeys(kit: Kit, type: PartType): ItemKey[] {
  const entry = kit[type];
  if (!entry || entry.count <= 0) return [];
  if (CATALOG[type].valueKind === null) return [type];
  return kitTypeValues(kit, type).map((v) => itemKey(type, v));
}

/** その品物が部品セットにあるか(種類があり、値のある種類は値が values にある)。 */
export function kitHasItem(kit: Kit, type: PartType, value: number | undefined): boolean {
  const entry = kit[type];
  if (!entry || entry.count <= 0) return false;
  if (CATALOG[type].valueKind === null) return true;
  return value !== undefined && (entry.values ?? []).includes(value);
}

/** 部品セットにある、値のある種類ごとの値(`constraintsOf` の allowedValues)。 */
export function kitAllowedValues(kit: Kit): Partial<Record<ValuedType, number[]>> {
  const out: Partial<Record<ValuedType, number[]>> = {};
  for (const type of PART_TYPES) {
    if (CATALOG[type].valueKind === null) continue;
    const values = kitTypeValues(kit, type);
    if (values.length > 0) out[type as ValuedType] = values;
  }
  return out;
}

/** 部品セットの種類ごとの数(`constraintsOf` の limits)。 */
export function kitLimits(kit: Kit): Partial<Record<PartType, number>> {
  const out: Partial<Record<PartType, number>> = {};
  for (const type of PART_TYPES) {
    const n = kitTypeTotal(kit, type);
    if (n > 0) out[type] = n;
  }
  return out;
}

/** 盤上の固定でない、その種類の部品の数。 */
export function kitPlaced(board: Pick<BoardState, 'parts'>, type: PartType): number {
  return board.parts.filter((p) => !p.fixed && p.type === type).length;
}

/** その品物を盤にあと何個置けるか(部品セットの数 − 盤上の固定でない同じ種類の数。下限 0。部品セットにない品物は 0)。 */
export function kitRemaining(kit: Kit, board: Pick<BoardState, 'parts'>, key: ItemKey): number {
  const item = parseItemKey(key);
  if (!item || !kitHasItem(kit, item.type, item.value)) return 0;
  return Math.max(0, kitTypeTotal(kit, item.type) - kitPlaced(board, item.type));
}

/** 部品セットに収まらない部品(固定でないもの)の品物のキー(重複なし。収まっていれば空)。数を超えた種類は type 名、値が合わないものは品物のキー。 */
export function kitMisfits(kit: Kit, board: Pick<BoardState, 'parts'>): string[] {
  const out = new Set<string>();
  const byType = new Map<PartType, number>();
  for (const p of board.parts) {
    if (p.fixed) continue;
    byType.set(p.type, (byType.get(p.type) ?? 0) + 1);
    if (!kitHasItem(kit, p.type, p.value)) out.add(itemKey(p.type, p.value));
  }
  for (const [type, n] of byType) if (n > kitTypeTotal(kit, type)) out.add(type);
  return [...out];
}

/** 部品セットの一覧。種類ごとに 1 行(`抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)`、値のない種類は `ダイオード × 5`)。種類は `CATALOG` の並び、値は小さい順。 */
export function kitLines(stage: { kit?: Kit }): string[] {
  const kit = stage.kit ?? {};
  return PART_TYPES.flatMap((type) => {
    const entry = kit[type];
    if (!entry) return [];
    const values = kitTypeValues(kit, type);
    const tail = values.length === 0 ? '' : `(${values.map((v) => formatValue(type, v)).join('・')})`;
    return [`${CATALOG[type].label} × ${entry.count}${tail}`];
  });
}

const SPACED_TYPES: readonly PartType[] = ['resistor', 'capacitor', 'inductor'];

/**
 * 値の離し方の検査。部品セットの抵抗・コンデンサ・コイルで、同じ種類の 2 つの値の比が 2 未満(誤差 1e-9 は許す)の組があれば、
 * その組を書いた文を返す。なければ null。電池・可変抵抗・可変コンデンサ・ツェナー・トランス・遅延は見ない。
 */
export function kitSpacingProblem(kit: Kit): string | null {
  for (const type of SPACED_TYPES) {
    const values = kitTypeValues(kit, type);
    for (let i = 1; i < values.length; i++) {
      if (values[i] / values[i - 1] < 2 - 1e-9) {
        return `${CATALOG[type].label}の ${formatValue(type, values[i - 1])} と ${formatValue(type, values[i])} は近すぎます(2 倍以上離してください)`;
      }
    }
  }
  return null;
}
