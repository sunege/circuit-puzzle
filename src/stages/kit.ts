// 部品セット(T258・T264。フェーズ 3.50)の純粋な計算。種類ごとの「数 + 使える値」。DOM には触れない。
import { CATALOG, FAMILY_MEMBER_LABELS, PART_FAMILIES, PART_FAMILY_LABELS, PART_TYPES, familyOf } from '../board/catalog';
import type { PartFamily } from '../board/catalog';
import { formatValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, ValuedType } from '../board/model';

/**
 * 部品セットの 1 行。count はその種類(まとまりなら、まとまり全体)を置ける数。
 * 値のある種類は values(小さい順・重複なし)が必須、値のない種類は書かない。
 * まとまり(`transistor`・`gate`。T267)は types(使える仲間の種類。`PART_FAMILIES` の順)が必須で、values は書けない。
 */
export interface KitEntry {
  count: number;
  values?: number[];
  types?: PartType[];
}

export type Kit = Readonly<Partial<Record<PartType | PartFamily, KitEntry>>>;

/** 数える単位の名前: まとまりの仲間はまとまり、ほかは種類そのもの。 */
function unitOf(type: PartType): PartType | PartFamily {
  return familyOf(type) ?? type;
}

/** 部品セットのその種類の行。まとまりの仲間は、まとまりの行(types にない仲間は undefined)。 */
function entryOf(kit: Kit, type: PartType): KitEntry | undefined {
  const family = familyOf(type);
  if (family === null) return kit[type];
  const entry = kit[family];
  return entry?.types?.includes(type) ? entry : undefined;
}

/** 部品セットのその種類の数(なければ 0)。まとまりの仲間は、まとまり全体の数(types にない仲間は 0)。 */
export function kitTypeTotal(kit: Kit, type: PartType): number {
  return entryOf(kit, type)?.count ?? 0;
}

/** 部品セットのまとまりごとの数(`constraintsOf` の familyLimits)。 */
export function kitFamilyLimits(kit: Kit): Partial<Record<PartFamily, number>> {
  const out: Partial<Record<PartFamily, number>> = {};
  for (const f of Object.keys(PART_FAMILIES) as PartFamily[]) {
    const n = kit[f]?.count ?? 0;
    if (n > 0) out[f] = n;
  }
  return out;
}

/** 部品セットのその種類の使える値(小さい順。値のない種類・ない種類は空)。 */
export function kitTypeValues(kit: Kit, type: PartType): number[] {
  return [...(entryOf(kit, type)?.values ?? [])].sort((a, b) => a - b);
}

/** 部品セットのその種類の品物のキー(値の小さい順。値のない種類は type だけ。ない種類は空)。 */
export function kitTypeKeys(kit: Kit, type: PartType): ItemKey[] {
  const entry = entryOf(kit, type);
  if (!entry || entry.count <= 0) return [];
  if (CATALOG[type].valueKind === null) return [type];
  return kitTypeValues(kit, type).map((v) => itemKey(type, v));
}

/** その品物が部品セットにあるか(種類があり、値のある種類は値が values にある)。 */
export function kitHasItem(kit: Kit, type: PartType, value: number | undefined): boolean {
  const entry = entryOf(kit, type);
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
    if (n > 0) out[type] = n; // 仲間は types にあれば、まとまりの数
  }
  return out;
}

/** 盤上の固定でない、その種類の部品の数。まとまりの仲間は、同じまとまりの部品の数の合計。 */
export function kitPlaced(board: Pick<BoardState, 'parts'>, type: PartType): number {
  const unit = unitOf(type);
  return board.parts.filter((p) => !p.fixed && unitOf(p.type) === unit).length;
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
  const byUnit = new Map<PartType | PartFamily, number>();
  for (const p of board.parts) {
    if (p.fixed) continue;
    const unit = unitOf(p.type);
    byUnit.set(unit, (byUnit.get(unit) ?? 0) + 1);
    if (!kitHasItem(kit, p.type, p.value)) out.add(itemKey(p.type, p.value));
  }
  for (const [unit, n] of byUnit) if (n > (kit[unit]?.count ?? 0)) out.add(unit);
  return [...out];
}

/** 部品セットの一覧。種類ごとに 1 行(`抵抗 × 4(470 Ω・1.8 kΩ・4.7 kΩ)`、値のない種類は `ダイオード × 5`、まとまりは `トランジスタ × 2(NPN・PNP)`)。種類は `CATALOG` の並び(まとまりは最初の仲間の位置)、値は小さい順。 */
export function kitLines(stage: { kit?: Kit }): string[] {
  const kit = stage.kit ?? {};
  return PART_TYPES.flatMap((type) => {
    const family = familyOf(type);
    if (family !== null) {
      const entry = kit[family];
      if (!entry || PART_TYPES.find((t) => familyOf(t) === family) !== type) return [];
      const names = PART_FAMILIES[family].filter((t) => entry.types?.includes(t)).map((t) => FAMILY_MEMBER_LABELS[t] ?? CATALOG[t].label);
      return [`${PART_FAMILY_LABELS[family]} × ${entry.count}(${names.join('・')})`];
    }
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
