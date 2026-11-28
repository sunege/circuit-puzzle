// トレイの種類タブ(T40)の純粋な計算。DOM には触れない。
import { CATALOG } from '../board/catalog';
import { defaultItemKey, hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import { ownedCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import { isFreeStage, isInventoryFree, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { availableCount, placedCount, placedItemCount, trayItems, trayTypes, typeLimitReached } from './placement';
import type { AvailabilityReason } from './placement';
import { usableInStage } from './shopModel';

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues' | 'lab' | 'custom'> & { ground?: StageDef['ground'] };

/** 最初に開くタブ: 手持ちから置ける品物がある最初の種類。なければ先頭の種類。種類がなければ null。 */
export function initialTrayType(save: SaveData, stage: StageLike, board: BoardState): PartType | null {
  const types = trayTypes(stage, save);
  const ready = types.find((t) => trayItems(save, stage, t).some((k) => availableCount(stage, board, k, save) > 0));
  return ready ?? types[0] ?? null;
}

/** 種類の状態: どれか置ける(ok)、上限に達した(stageLimit)、手持ちが尽きた(inventory)。 */
export function trayTypeReason(save: SaveData, stage: StageLike, board: BoardState, type: PartType): AvailabilityReason {
  if (trayItems(save, stage, type).some((k) => availableCount(stage, board, k, save) > 0)) return 'ok';
  return typeLimitReached(stage, board, type) ? 'stageLimit' : 'inventory';
}

/** タブの右肩の「盤上の数/上限」。自由な面は上限がないので「2 個」と盤上の数だけ。 */
export function tabCountText(stage: StageLike, board: BoardState, type: PartType): string {
  const n = placedCount(board, type);
  return isFreeStage(stage) ? `${n} 個` : `${n}/${typeLimitOf(stage, type)}`;
}

/** 売れる数(手持ち − 盤上のその品物)。盤に置いた分は売らない。 */
export function sellableCount(save: SaveData, board: BoardState, key: ItemKey): number {
  return Math.max(0, ownedCount(save, key) - placedItemCount(board, key));
}

/** 「＋ 買う」で最初に選んでおく品物: 既定の値がこの面で使えればそれ、だめなら使える最初の値。 */
export function initialBuyKey(stage: StageLike, type: PartType): ItemKey {
  if (!hasItemValue(type)) return type;
  const def = CATALOG[type].defaultValue;
  if (def !== undefined && usableInStage(stage, type, def)) return itemKey(type, def);
  const first = (CATALOG[type].candidates ?? []).find((v) => usableInStage(stage, type, v));
  return first === undefined ? defaultItemKey(type) : itemKey(type, first);
}

/**
 * 種類のボタンを押したときに「置く」品物(T82)。最後に使った値が置ければそれ、なければ置ける値の最小。
 * 値のない種類はその 1 つ。置けるものがなければ null。実験室(T89)・自作の問題(T108)は最後に使った値がなければ種類の既定の値(電池なら 9 V)。
 */
export function defaultPlaceKey(save: SaveData, stage: StageLike, board: BoardState, type: PartType, lastUsed?: ItemKey): ItemKey | null {
  if (lastUsed !== undefined && parseItemKey(lastUsed)?.type === type && availableCount(stage, board, lastUsed, save) > 0) return lastUsed;
  const items = trayItems(save, stage, type);
  const first = isInventoryFree(stage) && items.includes(defaultItemKey(type)) ? defaultItemKey(type) : undefined;
  return first !== undefined && availableCount(stage, board, first, save) > 0 ? first : (items.find((k) => availableCount(stage, board, k, save) > 0) ?? null);
}
