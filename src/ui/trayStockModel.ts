// ★ を編集する格子(T252。交換のポップアップの「★ を編集」)と、部品代の文。DOM に触れない。
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import { isFavorite, isInStock, priceOf } from '../game/progress';
import type { SaveData } from '../game/progress';
import { isInventoryFree } from '../stages/types';
import type { StageDef } from '../stages/types';
import { usableInStage } from './shopModel';
import type { ValueGridChipInfo } from './valueGrid';

export const STOCK_UNUSABLE = 'このステージでは使えません';
export const FAVORITE_IMPOSSIBLE = '★ を付けられない値です';

/** 種類の値段を「部品代」として出す文(値段のない種類は空)。 */
export function partCostText(type: PartType): string {
  const price = priceOf(type);
  return price === undefined ? '' : `部品代 ${price} コイン(コストの星の目安)`;
}

/**
 * ★ を編集する格子のマス 1 つ。★ の ON/OFF のトグル(ON は下段に「★」)。
 * 品物のキーとして読めない値(実験室だけの値)は付けられない。パズルでは在庫にないものも押せない(「未解放」)。
 * その面で使えない値は薄くする。current は今の値(盤に置いてあるもの。「いま」の札を付ける)。
 */
export function favoriteChipInfo(
  save: SaveData,
  stage: Pick<StageDef, 'limits' | 'allowedValues' | 'lab' | 'custom' | 'kit'>,
  key: ItemKey,
  current?: ItemKey,
): ValueGridChipInfo {
  const item = parseItemKey(key);
  if (!item) return { sub: '', disabled: true, title: FAVORITE_IMPOSSIBLE };
  if (!isInventoryFree(stage) && !isInStock(save, key)) return { sub: '未解放', disabled: true, title: 'まだ在庫にありません' };
  const ok = usableInStage(stage, item.type, item.value);
  const on = isFavorite(save, key, stage.lab === true);
  const title = !ok ? STOCK_UNUSABLE : on ? '★ を外す' : '★ を付ける';
  return { sub: on ? '★' : '', on, ...(key === current ? { current: true } : {}), ...(ok ? {} : { dim: true }), title };
}
