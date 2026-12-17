// トレイと交換に出す品物(在庫の全部の値 / 使える値 ∩ 在庫)を決める純粋な計算。DOM には触れない。
import { CATALOG } from '../board/catalog';
import { hasItemValue, itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType, PlacedPart, ValuedType } from '../board/model';
import { isFavorite, isInStock, stockKeys, valueAllowed } from '../game/stock';
import type { SaveData } from '../game/progress';
import { kitHasItem, kitTypeKeys } from '../stages/kit';
import { isInventoryFree } from '../stages/types';
import type { StageDef } from '../stages/types';

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues' | 'lab' | 'custom' | 'lesson' | 'kit'>;

/** その種類の値が面の allowedValues で決められているか(決まっている種類は「使える値 ∩ 在庫」、決まっていない種類は在庫のすべての値を並べる)。 */
export function valuesFixedByStage(stage: Pick<StageDef, 'allowedValues'>, type: PartType): boolean {
  return stage.allowedValues?.[type as ValuedType] !== undefined;
}

/**
 * その品物がトレイ・交換に並ぶか。実験室・自作の問題は値の候補のすべて。
 * ふつうの面は、allowedValues のある種類なら「使える値 ∩ 在庫」、そのほかは在庫にあるもの(★ かどうかは見ない)。allowedValues にない値は並ばない。
 */
export function isTrayItem(save: SaveData, stage: Pick<StageDef, 'allowedValues' | 'lab' | 'custom' | 'kit'>, key: ItemKey): boolean {
  const item = parseItemKey(key);
  if (stage.kit) return item !== null && kitHasItem(stage.kit, item.type, item.value);
  if (!item || !valueAllowed(stage, item.type, item.value)) return false;
  if (isInventoryFree(stage)) return true;
  return isInStock(save, key);
}

/**
 * トレイにカードを出す、その種類の品物。値の小さい順。値のない種類は type だけ。
 * 部品セットの面(T258)は部品セットの品物。実験室(T89)・自作の問題(T108)は値の候補のすべて(allowedValues で許される値)。
 * そのほかは `isTrayItem`(allowedValues のある種類は「使える値 ∩ 在庫」、ない種類は在庫のすべての値)。
 */
export function trayItems(save: SaveData, stage: StageLike, type: PartType): ItemKey[] {
  if (stage.kit) return kitTypeKeys(stage.kit, type); // 部品セットの面は部品セットだけ(在庫・★ は見ない。T258)
  if (isInventoryFree(stage)) {
    if (!hasItemValue(type)) return [type];
    const values = stage.allowedValues?.[type as ValuedType] ?? CATALOG[type].candidates ?? []; // 実験室のコンデンサは allowedValues が 1 nF〜(T92)
    // 電池は、実験室が受けるだけの値(回路例の基準の 2.5 V。T310)をトレイに出さない。単元の面は allowedValues のとおり(6 V・12 V。T337)
    const shown = type === 'battery' && stage.lesson !== true ? values.filter((v) => CATALOG.battery.candidates?.includes(v)) : values;
    return [...shown].sort((a, b) => a - b).map((v) => itemKey(type, v));
  }
  return stockKeys(save, type).filter((key) => isTrayItem(save, stage, key)); // 値の小さい順
}

/** `trayItems` のうち ★ のもの(値の小さい順)。実験室・自作の問題は候補のうち ★ のもの。 */
export function favoriteItems(save: SaveData, stage: StageLike, type: PartType): ItemKey[] {
  if (stage.kit) return [];
  return trayItems(save, stage, type).filter((key) => isFavorite(save, key, stage.lab === true));
}

/**
 * 置いた部品と差し替えられる、同じ種類の別の値の品物(`trayItems` から今の値を除く)。値の小さい順。
 * 値を持たない種類は null(「交換」を出さない)。種類の数は変わらないので面の上限は見ない。
 */
export function swapOptions(save: SaveData, stage: StageLike, part: PlacedPart): ItemKey[] | null {
  if (!hasItemValue(part.type)) return null;
  const current = partItemKey(part);
  return trayItems(save, stage, part.type).filter((key) => key !== current);
}
