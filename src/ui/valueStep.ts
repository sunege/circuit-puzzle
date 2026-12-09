// 選んだ部品の値を隣の値へ 1 つ動かす(T253 の「◀ ▶」「,」「.」)。純粋な計算。
import { hasItemValue, parseItemKey, partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PlacedPart } from '../board/model';
import type { SaveData } from '../game/progress';
import { isInventoryFree } from '../stages/types';
import { allSwapKeys, lessonSwapKeys, swapChoice } from './swapModel';
import { valuesFixedByStage } from './trayItems';

type StepStage = Parameters<typeof lessonSwapKeys>[1] & Parameters<typeof allSwapKeys>[1];

/** 交換のポップアップの「すべて」(単元の面・値が決まっている種類は使える値のチップ。部品セットの面は values)と同じ並び。値の小さい順。 */
export function stepKeys(save: SaveData, stage: StepStage, board: BoardState, part: PlacedPart): ItemKey[] {
  if (stage.kit) return lessonSwapKeys(save, stage, part).filter((k) => k === partItemKey(part) || swapChoice(save, stage, board, part, k).kind !== 'blocked'); // 部品セットの values(T258・T264)
  const fixed = stage.lesson === true || (!isInventoryFree(stage) && valuesFixedByStage(stage, part.type));
  return fixed ? lessonSwapKeys(save, stage, part) : allSwapKeys(save, stage, board, part);
}

/**
 * 今の値から dir 方向(1: 大きい値、-1: 小さい値)の隣の値の品物。なければ null。
 * 今の値が並びにないときは、その向きで一番近い値へ。
 */
export function stepValueKey(save: SaveData, stage: StepStage, board: BoardState, part: PlacedPart, dir: 1 | -1): ItemKey | null {
  if (!hasItemValue(part.type) || part.value === undefined || part.fixed) return null;
  const current = part.value;
  const values = stepKeys(save, stage, board, part)
    .map((k) => ({ key: k, value: parseItemKey(k)?.value }))
    .filter((e): e is { key: ItemKey; value: number } => e.value !== undefined && e.key !== partItemKey(part));
  const beyond = values.filter((e) => (dir === 1 ? e.value > current : e.value < current));
  if (beyond.length === 0) return null;
  return beyond.reduce((a, b) => (dir === 1 ? (b.value < a.value ? b : a) : b.value > a.value ? b : a)).key;
}
