// 交換のポップアップ(T39)で、値のチップ(と、まとまりの部品の種類のチップ。T120)をどう見せ、押したら何をするか。純粋な計算。
import { CATALOG, PART_FAMILIES, familyOf } from '../board/catalog';
import { hasItemValue, itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, PlacedPart } from '../board/model';
import { isInStock } from '../game/progress';
import type { SaveData } from '../game/progress';
import { isInventoryFree, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { placedCount, trayTypeShown } from './placement';
import { isTrayItem, trayItems } from './trayItems';
import { decadeTabs, usableInStage } from './shopModel';
import type { ValueGridChipInfo } from './valueGrid';

type StageLike = Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'custom' | 'lesson'>;

/**
 * 交換の候補 1 つの状態。
 * - current: 今の値。
 * - hand: 手持ちにある(allowedValues のある種類は「使える値 ∩ 在庫」)。押すとそのまま交換する。
 * - stock: 手持ちにはないが在庫にある。「在庫から選ぶ」で選ぶと、手持ちにも出して交換する。
 * - free: 実験室(T89)・自作の問題(T108)。手持ちを使わず、押すとそのまま交換する。
 * - blocked: 押せない(short はチップの下の文字、title は詳しい理由)。
 */
export type SwapChoice =
  | { kind: 'current' }
  | { kind: 'hand' }
  | { kind: 'free' }
  | { kind: 'stock' }
  | { kind: 'blocked'; short: string; title: string };

export const SWAP_UNUSABLE = { short: '使えません', title: 'この面では使えません' } as const;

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
  if (otherType && placedCount(board, item.type) >= typeLimitOf(stage, item.type)) {
    return { kind: 'blocked', short: '上限', title: 'この面の上限に達しています' };
  }
  if (isInventoryFree(stage)) return { kind: 'free' };
  if (isTrayItem(save, stage, key)) return { kind: 'hand' };
  if (!isInStock(save, key)) return { kind: 'blocked', short: '未解放', title: 'まだ在庫にありません' };
  return { kind: 'stock' };
}

/** 値の格子のチップの中身。 */
export function swapChipInfo(choice: SwapChoice): ValueGridChipInfo {
  switch (choice.kind) {
    case 'current':
      return { sub: 'いま', current: true, title: '今の値' };
    case 'hand':
      return { sub: '', title: 'この値に交換' };
    case 'free':
      return { sub: '', title: 'この値に交換' };
    case 'stock':
      return { sub: '', title: '在庫から出して交換' };
    case 'blocked':
      return { sub: choice.short, disabled: true, title: choice.title };
  }
}

/** 「手持ちを整える」状態のチップ: 手持ちの値(今の値以外)は「しまう」の札。今の値は盤に置いてあるのでそのまま(しまえない)。 */
export function swapTidyChipInfo(choice: SwapChoice): ValueGridChipInfo {
  return choice.kind === 'hand' ? { sub: 'しまう', emphasis: true, title: '手持ちから在庫に戻す' } : swapChipInfo(choice);
}

/** 手持ちから在庫に戻せるか(手持ちの値で、今の値ではないもの)。 */
export function canStow(choice: SwapChoice): boolean {
  return choice.kind === 'hand';
}

/**
 * 交換の最初の段に並べる品物(T81): part と同じ種類で、今の値か手持ちにあるもの。値の小さい順。
 * 値のない種類は今の 1 つだけ。実験室(T89)・自作の問題(T108)は手持ちの段を出さないので、今の 1 つだけ。
 */
export function handSwapKeys(save: SaveData, stage: StageLike, board: BoardState, part: PlacedPart): ItemKey[] {
  const current = partItemKey(part);
  if (!hasItemValue(part.type) || part.value === undefined || isInventoryFree(stage)) return [current];
  const values = new Set<number>(CATALOG[part.type].candidates ?? []);
  values.add(part.value);
  return [...values]
    .sort((a, b) => a - b)
    .map((v) => itemKey(part.type, v))
    .filter((key) => {
      const kind = swapChoice(save, stage, board, part, key).kind;
      return kind === 'current' || kind === 'hand';
    });
}

/**
 * 手持ちの値を桁のタブ(`decadeTabs`)ごとに分ける(T207)。持っている値のない桁は出さない。並びは桁の順。
 * 値のない種類・桁のない種類は 1 グループ(ラベルは空)。タブのどこにも入らない値は、その値以下で一番大きい先頭値の桁へ。
 */
export function ownedDecadeGroups(type: PartType, keys: readonly ItemKey[]): { label: string; keys: ItemKey[] }[] {
  const tabs = decadeTabs(type);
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
