// トレイと交換に出す品物(手持ち / 使える値 ∩ 在庫)を決める純粋な計算。DOM には触れない。
import { CATALOG } from '../board/catalog';
import { hasItemValue, itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType, PlacedPart, ValuedType } from '../board/model';
import { inHand, isInStock, stockKeys, valueAllowed } from '../game/stock';
import type { SaveData } from '../game/progress';
import { isInventoryFree } from '../stages/types';
import type { StageDef } from '../stages/types';

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues' | 'lab' | 'custom'>;

/** その種類の値が面の allowedValues で決められているか(決まっている種類は、手持ちではなく「使える値 ∩ 在庫」を並べる)。 */
export function valuesFixedByStage(stage: Pick<StageDef, 'allowedValues'>, type: PartType): boolean {
  return stage.allowedValues?.[type as ValuedType] !== undefined;
}

/**
 * その品物がトレイ・交換の手持ちの段に並ぶか。実験室・自作の問題は値の候補のすべて。
 * ふつうの面は、allowedValues のある種類なら「使える値 ∩ 在庫」、そのほかは手持ちに出ているもの。allowedValues にない値は並ばない。
 */
export function isTrayItem(save: SaveData, stage: Pick<StageDef, 'allowedValues' | 'lab' | 'custom'>, key: ItemKey): boolean {
  const item = parseItemKey(key);
  if (!item || !valueAllowed(stage, item.type, item.value)) return false;
  if (isInventoryFree(stage)) return true;
  return valuesFixedByStage(stage, item.type) ? isInStock(save, key) : inHand(save, key);
}

/**
 * トレイにカードを出す、その種類の品物。値の小さい順。値のない種類は type だけ。
 * 実験室(T89)・自作の問題(T108)は手持ちによらず、値の候補のすべて(allowedValues で許される値)。
 * そのほかは `isTrayItem`(手持ち、または allowedValues のある種類の「使える値 ∩ 在庫」)。
 */
export function trayItems(save: SaveData, stage: StageLike, type: PartType): ItemKey[] {
  if (isInventoryFree(stage)) {
    if (!hasItemValue(type)) return [type];
    const values = stage.allowedValues?.[type as ValuedType] ?? CATALOG[type].candidates ?? []; // 実験室のコンデンサは allowedValues が 1 nF〜(T92)
    return [...values].sort((a, b) => a - b).map((v) => itemKey(type, v));
  }
  const keys = valuesFixedByStage(stage, type) ? stockKeys(save, type) : save.hand;
  const items: { key: ItemKey; value: number }[] = [];
  for (const key of keys) {
    const item = parseItemKey(key);
    if (!item || item.type !== type || !isTrayItem(save, stage, key)) continue;
    items.push({ key, value: item.value ?? 0 });
  }
  return items.sort((a, b) => a.value - b.value).map((i) => i.key);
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
