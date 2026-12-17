// 交換のポップアップ(T39)で、値のチップ(と、まとまりの部品の種類のチップ。T120)をどう見せ、押したら何をするか。純粋な計算。
import { LAB_CAPACITOR_VALUES } from '../board/eseries';
import { CATALOG, PART_FAMILIES, familyOf } from '../board/catalog';
import { hasItemValue, itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, PlacedPart, ValuedType } from '../board/model';
import { isFavorite, isInStock } from '../game/progress';
import type { SaveData } from '../game/progress';
import { kitHasItem, kitTypeValues } from '../stages/kit';
import { isInventoryFree, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { placedCount, trayTypeShown } from './placement';
import { trayItems } from './trayItems';
import { decadeTabs, usableInStage } from './shopModel';
import type { ValueGridChipInfo } from './valueGrid';

type StageLike = Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'custom' | 'lesson' | 'kit'>;

/**
 * 交換の候補 1 つの状態。
 * - current: 今の値。
 * - swap: 押すとそのまま交換する(在庫にある値。実験室・自作の問題は候補のすべて。部品セットの面は同じ種類なら常に)。
 * - blocked: 押せない(short はチップの下の文字、title は詳しい理由)。
 */
export type SwapChoice = { kind: 'current' } | { kind: 'swap' } | { kind: 'blocked'; short: string; title: string };

export const SWAP_UNUSABLE = { short: '使えません', title: 'このステージでは使えません' } as const;

/**
 * 置いた部品 part を key の品物に替えるとき、その品物はどの状態か。
 * key は同じ種類の別の値か、同じまとまりの別の種類(T120。値のない種類はキー = 種類)。
 */
export function swapChoice(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart, key: ItemKey): SwapChoice {
  const item = parseItemKey(key);
  const family = familyOf(part.type);
  const otherType = item !== null && item.type !== part.type;
  if (!item || (otherType && (family === null || familyOf(item.type) !== family))) return { kind: 'blocked', ...SWAP_UNUSABLE };
  if (key === partItemKey(part)) return { kind: 'current' };
  if (!usableInStage(stage, item.type, item.value)) return { kind: 'blocked', ...SWAP_UNUSABLE };
  if (stage.kit) {
    // 部品セットの面(在庫・★ は見ない。T258・T264)。部品セットにあれば、いつでも替えられる(同じまとまりの別の種類でも、まとまりの数は変わらない。T267)
    if (!kitHasItem(stage.kit, item.type, item.value)) return { kind: 'blocked', ...SWAP_UNUSABLE };
    return { kind: 'swap' };
  }
  if (otherType && placedCount(board, item.type) >= typeLimitOf(stage, item.type)) {
    return { kind: 'blocked', short: '上限', title: 'このステージの上限に達しています' };
  }
  if (isInventoryFree(stage) || isInStock(save, key)) return { kind: 'swap' };
  return { kind: 'blocked', short: '未解放', title: 'まだ在庫にありません' };
}

/** 値の格子のチップの中身。favorite なら下段に「★」を出す。 */
export function swapChipInfo(choice: SwapChoice, favorite = false): ValueGridChipInfo {
  switch (choice.kind) {
    case 'current':
      return { sub: 'いま', current: true, title: '今の値' };
    case 'swap':
      return { sub: favorite ? '★' : '', title: 'この値に交換' };
    case 'blocked':
      return { sub: choice.short, disabled: true, title: choice.title };
  }
}

/** 「すべて」のタブに押せる値として並ぶ品物(T253 の ◀ ▶ もこれを使う): part と同じ種類で、今の値か交換できる値(`candidates`・単元の面の `allowedValues`・今の値のうち、current または swap のもの)。値の小さい順。 */
export function allSwapKeys(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart): ItemKey[] {
  const current = partItemKey(part);
  if (!hasItemValue(part.type) || part.value === undefined) return [current];
  const values = new Set<number>(stage.kit ? kitTypeValues(stage.kit, part.type) : (CATALOG[part.type].candidates ?? []));
  if (stage.lesson === true) for (const v of stage.allowedValues?.[part.type as ValuedType] ?? []) values.add(v); // 単元の面は候補にない値(6 kΩ など)も使う(T336)
  if (stage.lab === true && part.type === 'capacitor') for (const v of LAB_CAPACITOR_VALUES) values.add(v); // 実験室は 1 nF から(T92)
  values.add(part.value);
  return [...values]
    .sort((a, b) => a - b)
    .map((v) => itemKey(part.type, v))
    .filter((key) => swapChoice(save, stage, board, part, key).kind !== 'blocked');
}

/** 「すべて」のタブに押せる値がいくつ並ぶか(今の値を含む。置いた直後の「値を選ぶ」を開く条件)。 */
export function allSwapCount(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart): number {
  return allSwapKeys(save, stage, board, part).length;
}

/** ★ のタブに並べる品物(T252): part と同じ種類の今の値と、その種類の ★ の値(交換できるもの)。値の小さい順。 */
export function favoriteSwapKeys(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart): ItemKey[] {
  const current = partItemKey(part);
  return allSwapKeys(save, stage, board, part).filter((key) => key === current || isFavorite(save, key, stage.lab === true));
}

/**
 * 値を桁のタブ(`decadeTabs`)ごとに分ける(T207)。並ぶ値のない桁は出さない。並びは桁の順。
 * 値のない種類・桁のない種類は 1 グループ(ラベルは空)。タブのどこにも入らない値は、その値以下で一番大きい先頭値の桁へ。
 */
export function ownedDecadeGroups(type: PartType, keys: readonly ItemKey[], lab = false): { label: string; keys: ItemKey[] }[] {
  const tabs = decadeTabs(type, lab);
  if (tabs.length === 0) return keys.length > 0 ? [{ label: '', keys: [...keys] }] : [];
  const groups = tabs.map((t) => ({ label: t.label, keys: [] as ItemKey[] }));
  for (const key of keys) {
    const value = parseItemKey(key)?.value;
    let i = value === undefined ? 0 : tabs.findIndex((t) => t.values.includes(value));
    if (i < 0 && value !== undefined) {
      i = 0;
      tabs.forEach((t, j) => {
        if ((t.values[0] ?? Infinity) <= value) i = j;
      });
    }
    groups[i].keys.push(key);
  }
  return groups.filter((g) => g.keys.length > 0);
}

/**
 * まとまりのある部品(T120)の種類のチップに並べる種類: その面で使える仲間(トレイに出る種類)を `PART_FAMILIES` の順に。
 * 今の種類はいつも含む。まとまりのない部品は空。
 */
export function familySwapTypes(save: SaveData, stage: StageLike, part: PlacedPart): PartType[] {
  const family = familyOf(part.type);
  if (family === null) return [];
  return PART_FAMILIES[family].filter((t) => t === part.type || trayTypeShown(stage, t, save));
}

/** 種類を選べる(使える仲間が 2 種類以上の)まとまりの部品か。置いた直後の選択と「⇄ 交換」に使う。 */
export function canSwapFamily(save: SaveData, stage: StageLike, part: PlacedPart): boolean {
  return familySwapTypes(save, stage, part).length >= 2;
}

/**
 * 単元の面(T176)の値のポップアップに並べる品物: その面で使える値(`trayItems`。値の小さい順)。今の値はいつも含む。
 * 値のない種類は今の 1 つだけ。
 */
export function lessonSwapKeys(save: SaveData, stage: Parameters<typeof trayItems>[1], part: PlacedPart): ItemKey[] {
  const current = partItemKey(part);
  if (!hasItemValue(part.type) || part.value === undefined) return [current];
  const keys = trayItems(save, stage, part.type);
  return keys.includes(current) ? keys : [...keys, current].sort((a, b) => (parseItemKey(a)?.value ?? 0) - (parseItemKey(b)?.value ?? 0));
}
