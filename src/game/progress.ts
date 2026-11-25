// 進行と経済の純粋ロジック。SaveData を受け取り、新しい SaveData を返す。
import type { BoardState, PartType } from '../board/model';
import type { StageDef } from '../stages/types';
import { INITIAL_INVENTORY, PART_DEBUT_STAGE, PRICES, REWARD_FIRST_CLEAR, REWARD_PER_STAR, SELL_RATE } from './economy';

export interface StageStars {
  clear: boolean;
  precision: boolean;
  cost: boolean;
}

export interface StageProgress {
  cleared: boolean;
  stars: StageStars;
  lastBoard?: BoardState;
}

export interface SaveData {
  version: 3;
  coins: number;
  inventory: Partial<Record<PartType, number>>;
  stages: Record<number, StageProgress>;
  debutsGranted: number[]; // debut を支給済みの面 id
}

export const NO_STARS: StageStars = { clear: false, precision: false, cost: false };

function priceOf(type: PartType): number | undefined {
  return (PRICES as Partial<Record<PartType, number>>)[type];
}

function debutStageOf(type: PartType): number | undefined {
  return (PART_DEBUT_STAGE as Partial<Record<PartType, number>>)[type];
}

export function createInitialSave(): SaveData {
  return { version: 3, coins: 0, inventory: { ...INITIAL_INVENTORY }, stages: {}, debutsGranted: [] };
}

export function isCleared(save: SaveData, stageId: number): boolean {
  return save.stages[stageId]?.cleared === true;
}

/** 面 1、または前の面がクリア済みなら遊べる。 */
export function canPlay(save: SaveData, stageId: number): boolean {
  return stageId === 1 || isCleared(save, stageId - 1);
}

/** 面に入る。初登場の素子があり、まだ支給していなければ手持ちに足す。 */
export function enterStage(
  save: SaveData,
  stage: StageDef,
): { save: SaveData; granted: Partial<Record<PartType, number>> } {
  if (!stage.debut || save.debutsGranted.includes(stage.id)) return { save, granted: {} };
  const inventory = { ...save.inventory };
  const granted: Partial<Record<PartType, number>> = {};
  for (const [type, n] of Object.entries(stage.debut) as [PartType, number][]) {
    if (n <= 0) continue;
    inventory[type] = (inventory[type] ?? 0) + n;
    granted[type] = n;
  }
  return { save: { ...save, inventory, debutsGranted: [...save.debutsGranted, stage.id] }, granted };
}

/** クリアを記録する。初回は REWARD_FIRST_CLEAR、新しく取った星 1 つごとに REWARD_PER_STAR。 */
export function applyClear(
  save: SaveData,
  stageId: number,
  stars: StageStars,
  board: BoardState,
): { save: SaveData; coinsEarned: number } {
  const prev = save.stages[stageId];
  const prevStars = prev?.stars ?? NO_STARS;
  const merged: StageStars = {
    clear: prevStars.clear || stars.clear,
    precision: prevStars.precision || stars.precision,
    cost: prevStars.cost || stars.cost,
  };
  const newStars =
    Number(merged.clear && !prevStars.clear) +
    Number(merged.precision && !prevStars.precision) +
    Number(merged.cost && !prevStars.cost);
  const coinsEarned = (prev?.cleared ? 0 : REWARD_FIRST_CLEAR) + newStars * REWARD_PER_STAR;
  return {
    save: {
      ...save,
      coins: save.coins + coinsEarned,
      stages: { ...save.stages, [stageId]: { cleared: true, stars: merged, lastBoard: board } },
    },
    coinsEarned,
  };
}

/** 途中の盤面を保存する(クリアの有無は変えない)。 */
export function saveStageBoard(save: SaveData, stageId: number, board: BoardState): SaveData {
  const prev = save.stages[stageId] ?? { cleared: false, stars: { ...NO_STARS } };
  return { ...save, stages: { ...save.stages, [stageId]: { ...prev, lastBoard: board } } };
}

/** その素子の初登場の面をクリア済みで、値段がついていればショップで買える。 */
export function isPurchasable(save: SaveData, type: PartType): boolean {
  const debut = debutStageOf(type);
  return debut !== undefined && priceOf(type) !== undefined && isCleared(save, debut);
}

export function buy(save: SaveData, type: PartType): SaveData {
  const price = priceOf(type);
  if (price === undefined || !isPurchasable(save, type)) throw new Error(`${type} はまだ買えません`);
  if (save.coins < price) throw new Error(`コインが足りません(${price} 必要、持っているのは ${save.coins})`);
  return {
    ...save,
    coins: save.coins - price,
    inventory: { ...save.inventory, [type]: (save.inventory[type] ?? 0) + 1 },
  };
}

export function sell(save: SaveData, type: PartType): SaveData {
  const price = priceOf(type);
  if (price === undefined) throw new Error(`${type} は売れません`);
  const have = save.inventory[type] ?? 0;
  if (have <= 0) throw new Error(`${type} を持っていません`);
  return {
    ...save,
    coins: save.coins + Math.floor(price * SELL_RATE),
    inventory: { ...save.inventory, [type]: have - 1 },
  };
}

/** 盤面にあと何個置けるか: min(面の上限, 手持ち) − 置いた数(0 未満にしない)。 */
export function placeableCount(save: SaveData, stage: Pick<StageDef, 'limits'>, type: PartType, placedCount: number): number {
  const limit = stage.limits[type] ?? 0;
  const have = save.inventory[type] ?? 0;
  return Math.max(0, Math.min(limit, have) - placedCount);
}

/**
 * 前回の盤面を手持ちに合わせる。売って減った分や上限を超える分の部品は、後ろのものから外す
 * (固定部品は触らない。配線はそのまま残す)。
 */
export function fitBoardToInventory(save: SaveData, stage: StageDef, board: BoardState): BoardState {
  const kept: Partial<Record<PartType, number>> = {};
  const parts = board.parts.filter((p) => {
    if (p.fixed) return true;
    const allowed = Math.min(stage.limits[p.type] ?? 0, save.inventory[p.type] ?? 0);
    const n = kept[p.type] ?? 0;
    if (n >= allowed) return false;
    kept[p.type] = n + 1;
    return true;
  });
  return parts.length === board.parts.length ? board : { ...board, parts };
}
