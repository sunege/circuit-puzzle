// ショップの「道具・飾り」の棚のカードの状態(T185、純粋)。
import type { GoodDef } from '../game/economy';
import { activeLook, boughtGood, goodSellPrice, ownsGood } from '../game/goods';
import type { SaveData } from '../game/progress';

/** カードの主ボタン: 買う / 使う / 使用中 / 持っている。授業モードで買っていない品物は 'classroom'(札だけ)。 */
export type GoodAction = 'buy' | 'use' | 'using' | 'owned';

export interface GoodCardState {
  action: GoodAction;
  /** 主ボタンを押せないか(コインが足りない・持っている)。 */
  disabled: boolean;
  /** 主ボタンの文字。 */
  label: string;
  /** カードの注意書き(「コインが足りません」)。 */
  note: string | null;
  /** 売れるなら戻るコイン、売れないなら null。 */
  sell: number | null;
  /** 授業モード・全開放で、買わずに持っている扱いのときの札(「授業モード」)。 */
  tag: string | null;
}

export function goodCardState(save: SaveData, good: GoodDef): GoodCardState {
  const bought = boughtGood(save, good.id);
  const sell = bought ? goodSellPrice(good) : null;
  const tag = !bought && ownsGood(save, good.id) ? (save.classroom === true ? '授業モード' : '全開放') : null;
  if (!ownsGood(save, good.id)) {
    const short = save.coins < good.price;
    return { action: 'buy', disabled: short, label: `買う ${good.price}`, note: short ? 'コインが足りません' : null, sell, tag };
  }
  if (good.kind === 'board' || good.kind === 'wire') {
    const using = activeLook(save)[good.kind] === good.id;
    return { action: using ? 'using' : 'use', disabled: false, label: using ? '使用中' : '使う', note: null, sell, tag };
  }
  return { action: 'owned', disabled: true, label: '持っている', note: null, sell, tag };
}
