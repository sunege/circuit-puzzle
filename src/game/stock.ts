// 在庫(置ける品物の集まり。数なし)と手持ち(トレイに出しておく品物の並び。数なし)の純粋ロジック。
import { CATALOG } from '../board/catalog';
import { LAB_CAPACITOR_VALUES } from '../board/eseries';
import { itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, ValuedType } from '../board/model';
import { getStage } from '../stages';
import { isInventoryFree, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { INITIAL_INVENTORY, debutStageOf, priceOf } from './economy';
import type { SaveData } from './progress';

/** 初期の品物のキー(並びは `INITIAL_INVENTORY` の順)。 */
export const INITIAL_KEYS: readonly ItemKey[] = Object.keys(INITIAL_INVENTORY);

/** 面 id の `debut`(支給する品物と個数)。面が見つからなければ空。 */
export function debutOfStage(stageId: number): Record<ItemKey, number> {
  try {
    return getStage(stageId).debut ?? {};
  } catch {
    return {};
  }
}

/** 在庫に入る種類か(値段と初登場の面があり、実験室だけの種類ではない)。 */
function stockable(type: PartType): boolean {
  return priceOf(type) !== undefined && debutStageOf(type) !== undefined;
}

/** その種類の品物のキーの全部(値の小さい順)。値のない種類は 1 つ。 */
function typeKeys(type: PartType): ItemKey[] {
  if (CATALOG[type].valueKind === null) return [type];
  const values = new Set<number>(CATALOG[type].candidates ?? []);
  if (type === 'capacitor') for (const v of LAB_CAPACITOR_VALUES) values.add(v);
  return [...values].sort((a, b) => a - b).map((v) => itemKey(type, v));
}

/**
 * 在庫にあるか(置ける品物か)。次のどれか: 初期の品物、入ったことのある面の `debut`、
 * 種類の初登場の面をクリア済みで値が正しいキー、全開放なら値段のある種類の正しい値すべて。
 */
export function isInStock(save: SaveData, key: ItemKey): boolean {
  const item = parseItemKey(key);
  if (!item) return false;
  if (INITIAL_KEYS.includes(key)) return true;
  if (save.debutsGranted.some((id) => key in debutOfStage(id))) return true;
  if (!stockable(item.type)) return false;
  if (save.debugUnlockAll === true) return true;
  return save.stages[debutStageOf(item.type) ?? -1]?.cleared === true;
}

/** その種類の在庫の品物のキー(値の小さい順)。 */
export function stockKeys(save: SaveData, type: PartType): ItemKey[] {
  return typeKeys(type).filter((k) => isInStock(save, k));
}

/** 手持ちに出ているか。 */
export function inHand(save: SaveData, key: ItemKey): boolean {
  return save.hand.includes(key);
}

/** 在庫の品物を手持ちの末尾に足す。在庫にないキーは Error、すでにあれば同じ save。 */
export function addToHand(save: SaveData, key: ItemKey): SaveData {
  if (!isInStock(save, key)) throw new Error(`${key} は在庫にありません`);
  return inHand(save, key) ? save : { ...save, hand: [...save.hand, key] };
}

/** 手持ちからしまう(在庫は減らない)。なければ同じ save。 */
export function removeFromHand(save: SaveData, key: ItemKey): SaveData {
  return inHand(save, key) ? { ...save, hand: save.hand.filter((k) => k !== key) } : save;
}

/** その品物の値が面の allowedValues で許されるか(値のない種類・制限のない面は許す)。 */
export function valueAllowed(stage: Pick<StageDef, 'allowedValues'>, type: PartType, value: number | undefined): boolean {
  if (value === undefined) return true;
  const allowed = stage.allowedValues?.[type as ValuedType];
  return allowed === undefined || allowed.includes(value);
}

/**
 * 前回の盤面を在庫に合わせる。在庫にない品物の部品と、種類の上限を超える部品を後ろから外す
 * (固定部品・配線は残す)。実験室は何もしない。自作・単元の面は種類の上限だけを見る。
 */
export function fitBoardToStock(save: SaveData, stage: StageDef, board: BoardState): BoardState {
  if (stage.lab) return board;
  const free = isInventoryFree(stage);
  const byType: Partial<Record<PartType, number>> = {};
  const parts = board.parts.filter((p) => {
    if (p.fixed) return true;
    const t = byType[p.type] ?? 0;
    if (t >= typeLimitOf(stage, p.type) || (!free && !isInStock(save, partItemKey(p)))) return false;
    byType[p.type] = t + 1;
    return true;
  });
  return parts.length === board.parts.length ? board : { ...board, parts };
}
