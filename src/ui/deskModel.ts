// ホームの作業机(T186、純粋)。机に並べる飾りと、数の文を決める。
import { GOODS } from '../game/economy';
import type { GoodDef } from '../game/economy';
import { ownsGood } from '../game/goods';
import type { SaveData } from '../game/progress';

/** 飾りの品物(GOODS の順)。 */
export const DESK_GOODS: readonly GoodDef[] = GOODS.filter((g) => g.kind === 'desk');

export interface DeskView {
  /** 机に並べる飾り(買った順でなく GOODS の順。授業モード・全開放では全部)。 */
  items: GoodDef[];
  /** 「飾り 3 / 8」。 */
  countText: string;
}

export function deskItems(save: SaveData): DeskView {
  const items = DESK_GOODS.filter((g) => ownsGood(save, g.id));
  return { items, countText: `飾り ${items.length} / ${DESK_GOODS.length}` };
}
