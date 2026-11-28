// ショップの画面で使う、DOM に触れない計算(T33)。桁のタブ・手持ちの一覧・面から来たときの既定のタブ。
import { CATALOG, PART_TYPES } from '../board/catalog';
import { LAB_CAPACITOR_VALUES } from '../board/eseries';
import { formatValue, hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType, ValuedType } from '../board/model';
import { PRICES } from '../game/economy';
import { ownedCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import { typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';

/** ショップで売る種類(電池・抵抗・コンデンサ・スイッチ・切替スイッチ・ダイオードの順)。 */
export const SHOP_TYPES: readonly PartType[] = PART_TYPES.filter((t) => t in PRICES);

/** 桁のタブ 1 つ。 */
export interface DecadeTab {
  label: string;
  values: readonly number[];
}

/** 種類の値の候補を、桁のタブに分ける。抵抗は 24 個ずつ、コンデンサ・インダクタは 6 個ずつ、残りは最後のタブ。電池はタブ 1 つ。 */
export function decadeTabs(type: PartType, lab = false): DecadeTab[] {
  const values = lab && type === 'capacitor' ? LAB_CAPACITOR_VALUES : (CATALOG[type].candidates ?? []); // 実験室のコンデンサは 1 nF〜(T92)
  if (lab && type === 'capacitor') return chunk(values, 6, ['1 nF台', '10 nF台', '0.1 µF台', '1 µF台', '10 µF台', '100 µF台', '1000 µF']);
  if (type === 'resistor') return chunk(values, 24, ['10 Ω台', '100 Ω台', '1 kΩ台', '10 kΩ台', '100 kΩ台', '1 MΩ']);
  if (type === 'capacitor') return chunk(values, 6, ['0.1 µF台', '1 µF台', '10 µF台', '100 µF台', '1000 µF']);
  if (type === 'inductor') return chunk(values, 6, ['1 mH台', '10 mH台', '100 mH台', '1 H台', '10 H']);
  return values.length > 0 ? [{ label: '', values }] : [];
}

function chunk(values: readonly number[], size: number, labels: string[]): DecadeTab[] {
  return labels.map((label, i) => ({ label, values: values.slice(i * size, (i + 1) * size) })).filter((t) => t.values.length > 0);
}

/** その値が入っている桁のタブの番号(見つからなければ 0)。 */
export function decadeIndexOf(type: PartType, value: number, lab = false): number {
  const i = decadeTabs(type, lab).findIndex((t) => t.values.includes(value));
  return Math.max(0, i);
}

/** 手持ちの一覧の 1 行(種類ごと)。品物は値の小さい順。 */
export interface OwnedGroup {
  type: PartType;
  items: { key: ItemKey; value?: number; count: number }[];
}

/** 持っている品物を種類ごとにまとめる(ショップの種類の順)。数が 0 の品物・読めないキーは出さない。 */
export function ownedGroups(save: SaveData): OwnedGroup[] {
  const groups: OwnedGroup[] = [];
  for (const type of SHOP_TYPES) {
    const items: OwnedGroup['items'] = [];
    for (const [key, count] of Object.entries(save.inventory)) {
      const item = parseItemKey(key);
      if (!item || item.type !== type || count <= 0) continue;
      items.push(item.value === undefined ? { key, count } : { key, value: item.value, count });
    }
    if (items.length === 0) continue;
    items.sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
    groups.push({ type, items });
  }
  return groups;
}

/** 手持ちの一覧のチップの文言(「1 kΩ ×2」、値のない種類は「×1」)。 */
export function ownedChipText(type: PartType, value: number | undefined, count: number): string {
  const v = formatValue(type, value);
  return v === '' ? `×${count}` : `${v} ×${count}`;
}

type StageUse = Pick<StageDef, 'limits' | 'allowedValues' | 'lab'>;

/**
 * その面でその品物を使えるか。種類の上限が 0 なら使えない。値を持つ品物は allowedValues があればそれに含まれるか。
 */
export function usableInStage(stage: StageUse, type: PartType, value: number | undefined): boolean {
  if (typeLimitOf(stage, type) <= 0) return false;
  if (value === undefined || !hasItemValue(type)) return true;
  const allowed = stage.allowedValues?.[type as ValuedType];
  return allowed === undefined || allowed.includes(value);
}

/**
 * 面から来たときに最初に開く種類: その面で使える品物の手持ちの合計が、種類の上限に届かない最初の種類。
 * なければ先頭の種類。自由な面は上限が Infinity なので、電池を除く最初の売り物の種類(抵抗)になる。
 */
export function initialShopType(save: SaveData, stage: StageUse | null): PartType {
  const first = SHOP_TYPES[0] as PartType;
  if (!stage) return first;
  for (const type of SHOP_TYPES) {
    const limit = typeLimitOf(stage, type);
    if (limit <= 0) continue;
    let owned = 0;
    if (hasItemValue(type)) {
      for (const v of CATALOG[type].candidates ?? []) {
        if (usableInStage(stage, type, v)) owned += ownedCount(save, itemKey(type, v));
      }
    } else {
      owned = ownedCount(save, type);
    }
    if (owned < limit) return type;
  }
  return first;
}
