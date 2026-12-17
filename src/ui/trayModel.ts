// トレイの種類タブ(T40)の純粋な計算。DOM には触れない。
import { CATALOG, PART_FAMILIES, familyOf } from '../board/catalog';
import type { PartFamily } from '../board/catalog';
import { defaultItemKey, hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import type { SaveData } from '../game/progress';
import { favoriteItems } from './trayItems';
import { kitPlaced, kitTypeTotal } from '../stages/kit';
import { isFreeStage, typeLimitOf } from '../stages/types';
import type { StageDef } from '../stages/types';
import { availableCount, placedCount, trayItems, trayTypeShown, trayTypes, typeLimitReached } from './placement';
import type { AvailabilityReason } from './placement';
import { usableInStage } from './shopModel';

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues' | 'lab' | 'custom' | 'kit'> & { ground?: StageDef['ground'] };

/** 最初に開くタブ: 置ける品物がある最初の種類。なければ先頭の種類。種類がなければ null。 */
export function initialTrayType(save: SaveData, stage: StageLike, board: BoardState): PartType | null {
  const types = trayTypes(stage, save);
  const ready = types.find((t) => trayItems(save, stage, t).some((k) => availableCount(stage, board, k, save) > 0));
  return ready ?? types[0] ?? null;
}

/**
 * 種類の状態: どれか置ける(ok)、上限に達した(stageLimit)、置ける品物が在庫にない(inventory)。
 */
export function trayTypeReason(save: SaveData, stage: StageLike, board: BoardState, type: PartType): AvailabilityReason {
  if (trayItems(save, stage, type).some((k) => availableCount(stage, board, k, save) > 0)) return 'ok';
  if (typeLimitReached(stage, board, type)) return 'stageLimit';
  return 'inventory';
}

/** タブの右肩の「盤上の数/上限」。自由な面は上限がないので「2 個」と盤上の数だけ。 */
export function tabCountText(stage: StageLike, board: BoardState, type: PartType): string {
  if (stage.kit) return `${kitPlaced(board, type)}/${kitTypeTotal(stage.kit, type)}`; // まとまりの仲間は、まとまり全体の数(T267)
  const n = placedCount(board, type);
  return isFreeStage(stage) ? `${n} 個` : `${n}/${typeLimitOf(stage, type)}`;
}

/**
 * 種類のボタンを押したときに「置く」品物(T82)。最後に使った値 → ★ の値(小さい順で最初に置けるもの。実験室は既定の値が ★ ならそれ)→ 種類の既定の値(`defaultItemKey`)→ 置ける最初の値。
 * 値のない種類はその 1 つ。置けるものがなければ null。パズルも実験室・自作の問題も同じ順。
 */
export function defaultPlaceKey(save: SaveData, stage: StageLike, board: BoardState, type: PartType, lastUsed?: ItemKey): ItemKey | null {
  if (lastUsed !== undefined && parseItemKey(lastUsed)?.type === type && availableCount(stage, board, lastUsed, save) > 0) return lastUsed;
  const can = (k: ItemKey): boolean => availableCount(stage, board, k, save) > 0;
  const items = trayItems(save, stage, type);
  if (stage.kit) return items.find(can) ?? null; // 部品セットの面: 最後に使った値がなければ values の最小(T258・T264)
  const def = defaultItemKey(type);
  const favorites = favoriteItems(save, stage, type).filter(can);
  // 実験室は初期の ★ に小さい値(10 Ω など)が入るので、既定の値に ★ があればそれを置く
  const favorite = stage.lab === true && favorites.includes(def) ? def : favorites[0];
  return favorite ?? (items.includes(def) && can(def) ? def : undefined) ?? items.find(can) ?? null;
}

/** トレイのボタン 1 つ(T120)。ふつうの種類は members が 1 つ。まとまりはトレイに出る仲間を `PART_FAMILIES` の順に。 */
export interface TrayGroup {
  /** ボタンの識別(まとまりの名前か種類)。 */
  id: string;
  family: PartFamily | null;
  members: PartType[];
}

/** トレイに出る種類を、まとまりの仲間は 1 つのボタンにまとめる(並びは最初に出てくる仲間の位置)。separate なら種類ごと。 */
export function trayGroups(types: readonly PartType[], separate = false): TrayGroup[] {
  const groups: TrayGroup[] = [];
  const seen = new Set<PartFamily>();
  for (const type of types) {
    const family = familyOf(type);
    if (family === null || separate) groups.push({ id: type, family: null, members: [type] });
    else if (!seen.has(family)) {
      seen.add(family);
      groups.push({ id: family, family, members: PART_FAMILIES[family].filter((t) => types.includes(t)) });
    }
  }
  return groups;
}

/** その面で使えるまとまりの仲間(トレイに出る種類。`PART_FAMILIES` の順)。 */
export function familyMembersInStage(save: SaveData | undefined, stage: Pick<StageDef, 'limits' | 'lab' | 'kit'>, family: PartFamily): PartType[] {
  return PART_FAMILIES[family].filter((t) => trayTypeShown(stage, t, save));
}

/**
 * まとまりのボタンを押したときに「置く」仲間(T120)。最後に置いた・替えた種類(lastUsed)が置ければそれ、
 * なければ仲間の並びで最初に置ける種類。どれも置けなければ null。
 */
export function defaultFamilyMember(save: SaveData, stage: StageLike, board: BoardState, family: PartFamily, lastUsed?: PartType): PartType | null {
  const members = familyMembersInStage(save, stage, family);
  const can = (t: PartType): boolean => defaultPlaceKey(save, stage, board, t) !== null;
  if (lastUsed !== undefined && members.includes(lastUsed) && can(lastUsed)) return lastUsed;
  return members.find(can) ?? null;
}

/** ボタンの状態: 仲間のどれかが置ければ ok、どれも置けなければ最初の仲間の理由。 */
export function groupReason(save: SaveData, stage: StageLike, board: BoardState, members: readonly PartType[]): AvailabilityReason {
  const reasons = members.map((t) => trayTypeReason(save, stage, board, t));
  return reasons.includes('ok') ? 'ok' : (reasons[0] ?? 'stageLimit');
}

/** ボタンの右肩: 仲間の盤上の数の合計 / 上限の合計。自由な面は「N 個」。 */
export function groupCountText(stage: StageLike, board: BoardState, members: readonly PartType[]): string {
  if (members.length === 1 || stage.kit) return tabCountText(stage, board, members[0]); // 部品セットの面は、まとまりの残りを 1 回だけ(仲間を足さない。T267)
  const n = members.reduce((sum, t) => sum + placedCount(board, t), 0);
  return isFreeStage(stage) ? `${n} 個` : `${n}/${members.reduce((sum, t) => sum + typeLimitOf(stage, t), 0)}`;
}
