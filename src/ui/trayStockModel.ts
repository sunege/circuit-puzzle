// 在庫の格子(トレイの「＋ 在庫」・交換の「在庫から選ぶ」)で使う、DOM に触れない文言と状態。
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import { inHand, isInStock, priceOf } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { usableInStage } from './shopModel';
import { valuesFixedByStage } from './trayItems';
import type { ValueGridChipInfo } from './valueGrid';

export const STOCK_UNUSABLE = 'この面では使えません';

/** 種類の値段を「部品代」として出す文(値段のない種類は空)。 */
export function partCostText(type: PartType): string {
  const price = priceOf(type);
  return price === undefined ? '' : `部品代 ${price} コイン(コストの星の目安)`;
}

/**
 * 在庫の格子のマス 1 つ。在庫にないものは押せない(「未解放」)。手持ちは ✓ と強調(色だけに頼らない)。
 * その面で使えない値は薄くする。
 */
export function stockChipInfo(save: SaveData, stage: Pick<StageDef, 'limits' | 'allowedValues' | 'lab'>, key: ItemKey): ValueGridChipInfo {
  const item = parseItemKey(key);
  if (!item) return { sub: '', disabled: true };
  if (!isInStock(save, key)) return { sub: '未解放', disabled: true, title: 'まだ在庫にありません' };
  const ok = usableInStage(stage, item.type, item.value);
  const hand = inHand(save, key);
  const title = !ok ? STOCK_UNUSABLE : hand ? '手持ち(押すとしまう)' : '手持ちに出す';
  return { sub: hand ? '✓' : '', ...(hand ? { emphasis: true } : {}), ...(ok ? {} : { dim: true }), title };
}

/** 格子の上の案内: 使える値が決まっている種類ならその注意、手持ちが空なら出し方、あれば戻し方。 */
export function stockGuide(stage: Pick<StageDef, 'allowedValues'>, type: PartType, handCount: number): string {
  if (valuesFixedByStage(stage, type)) return 'この面は使える値が決まっています。在庫の値が自動で並びます。';
  return handCount === 0 ? '＋ 在庫から出してください' : '✓ の値を押すと在庫に戻します';
}
