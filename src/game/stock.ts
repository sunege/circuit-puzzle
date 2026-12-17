// 在庫(置ける品物の集まり。数なし)と ★ お気に入り(品物の並び。数なし)の純粋ロジック。
import { CATALOG, familyOf } from '../board/catalog';
import { INDUCTOR_VALUES, LAB_CAPACITOR_VALUES, RESISTOR_VALUES } from '../board/eseries';
import { itemKey, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType, ValuedType } from '../board/model';
import { getStage } from '../stages';
import { kitHasItem, kitTypeTotal } from '../stages/kit';
import type { Kit } from '../stages/kit';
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
  return [...(CATALOG[type].candidates ?? [])].sort((a, b) => a - b).map((v) => itemKey(type, v));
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
  if (item.value !== undefined && !(CATALOG[item.type].candidates ?? []).includes(item.value)) return false; // 実験室だけの値は入れない
  if (save.debugUnlockAll === true) return true;
  return save.stages[debutStageOf(item.type) ?? -1]?.cleared === true;
}

/** その種類の在庫の品物のキー(値の小さい順)。 */
export function stockKeys(save: SaveData, type: PartType): ItemKey[] {
  return typeKeys(type).filter((k) => isInStock(save, k));
}

/** 実験室の ★ の初期値: 抵抗・コンデンサ・コイルの各桁のこの数字の値。一番上の桁の 1 MΩ・1000 µF・10 H は候補が 1 の値だけ。 */
const LAB_DEFAULT_DIGITS: readonly (readonly [ValuedType, readonly number[], readonly number[]])[] = [
  ['resistor', RESISTOR_VALUES, [1, 2, 3, 4.7]],
  ['capacitor', LAB_CAPACITOR_VALUES, [1, 2.2, 4.7, 6.8]],
  ['inductor', INDUCTOR_VALUES, [1, 2.2, 4.7, 6.8]],
];

/** 値の上 2 桁(4700 → 4.7)。 */
const leading = (v: number): number => Number((v / 10 ** Math.floor(Math.log10(v))).toPrecision(2));

export const LAB_DEFAULT_FAVORITES: readonly ItemKey[] = LAB_DEFAULT_DIGITS.flatMap(([type, values, digits]) =>
  values.filter((v) => digits.includes(leading(v))).map((v) => itemKey(type, v)),
);

/** 実験室の ★ を作るときの並び: 渡した ★ のあとに、まだない初期値を足す。 */
export function withLabDefaults(favorites: readonly ItemKey[]): ItemKey[] {
  return [...new Set([...favorites, ...LAB_DEFAULT_FAVORITES])];
}

/** ★ お気に入りか。lab なら実験室の ★(パズルとは別の一覧)。 */
export function isFavorite(save: SaveData, key: ItemKey, lab = false): boolean {
  return (lab ? save.labFavorites : save.favorites).includes(key);
}

/** ★ を末尾に足す(すでにあれば同じ save)。品物のキーとして読めないものは同じ save。在庫は見ない。 */
export function addFavorite(save: SaveData, key: ItemKey): SaveData {
  if (parseItemKey(key) === null || isFavorite(save, key)) return save;
  return { ...save, favorites: [...save.favorites, key] };
}

/** ★ を付ける・外す(lab なら実験室の ★)。品物のキーとして読めないものは同じ save。在庫は見ない。 */
export function toggleFavorite(save: SaveData, key: ItemKey, lab = false): SaveData {
  if (parseItemKey(key) === null) return save;
  const list = lab ? save.labFavorites : save.favorites;
  const next = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  return lab ? { ...save, labFavorites: next } : { ...save, favorites: next };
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
  if (stage.kit) return fitBoardToKit(stage.kit, board);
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

/** 部品セットにない値の部品と、種類の数を超える部品を後ろから外す。固定部品・配線は残す。 */
function fitBoardToKit(kit: Kit, board: BoardState): BoardState {
  const used: Partial<Record<string, number>> = {};
  const parts = board.parts.filter((p) => {
    if (p.fixed) return true;
    const unit = familyOf(p.type) ?? p.type; // まとまりの仲間は、まとまりで数える(T267)
    const n = used[unit] ?? 0;
    if (!kitHasItem(kit, p.type, p.value) || n >= kitTypeTotal(kit, p.type)) return false;
    used[unit] = n + 1;
    return true;
  });
  return parts.length === board.parts.length ? board : { ...board, parts };
}
