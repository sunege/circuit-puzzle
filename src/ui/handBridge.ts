// 手持ちの数をなくしたあと、T241 が画面を直すまでのつなぎ。画面の「買う・売る」は、在庫の品物を手持ちに出す・しまうに置き換える(コインは動かない)。
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import { addToHand, inHand, isInStock, removeFromHand } from '../game/progress';
import type { SaveData } from '../game/progress';

/** 手持ちに出ていれば 1、なければ 0。 */
export const ownedCount = (save: SaveData, key: ItemKey): number => (inHand(save, key) ? 1 : 0);
/** その種類の手持ちの品物の数。 */
export const ownedTypeCount = (save: SaveData, type: PartType): number => save.hand.filter((k) => parseItemKey(k)?.type === type).length;
export const isPurchasable = isInStock;
export const buy = addToHand;
export const sell = removeFromHand;
