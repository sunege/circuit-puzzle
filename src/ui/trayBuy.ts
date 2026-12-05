// トレイから買う(T40): 「＋ 買う」で、その種類の値の格子をショップと同じ −/＋ でポップアップに出す。
import { CATALOG } from '../board/catalog';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { BoardState, PartType } from '../board/model';
import { priceOf } from '../game/progress';
import { isPurchasable, ownedCount } from './handBridge';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { openPopover } from './popover';
import type { AnchorRect } from './popover';
import { createShopStepper } from './screens/shopStepper';
import type { StepperView } from './screens/shopStepper';
import { usableInStage } from './shopModel';
import { initialBuyKey, sellableCount } from './trayModel';
import { createValueGrid } from './valueGrid';

const UNUSABLE = 'この面では使えません';

export interface TrayBuyOptions {
  /** ポップアップを重ねる要素(play の画面)。 */
  host: HTMLElement;
  anchor(): AnchorRect | null;
  stage: StageDef;
  type: PartType;
  save(): SaveData;
  board(): BoardState;
  /** n 個買う(n > 0)か売る(n < 0)。 */
  trade(key: ItemKey, n: number): void;
  /** true を返す要素への pointerdown では閉じない(「＋ 買う」のカード)。 */
  ignoreOutside?(target: Node): boolean;
  onClose(): void;
}

export interface TrayBuy {
  /** 手持ち・コインが変わったら描き直す。 */
  update(): void;
  close(): void;
}

export function openTrayBuy(o: TrayBuyOptions): TrayBuy {
  const { stage, type } = o;
  const stepper = createShopStepper((key, n) => o.trade(key, n));

  const view = (key: ItemKey): StepperView => {
    const save = o.save();
    const item = parseItemKey(key);
    const owned = ownedCount(save, key);
    const sellable = sellableCount(save, o.board(), key);
    const notes: string[] = [];
    if (item && !usableInStage(stage, item.type, item.value)) notes.push(UNUSABLE);
    if (owned > sellable) notes.push(`盤上の ${owned - sellable} 個は売れません`);
    return { key, price: priceOf(type) ?? 0, coins: save.coins, owned, sellable, purchasable: isPurchasable(save, key), note: notes.join(' ・ ') };
  };

  const grid = createValueGrid({
    type,
    selected: initialBuyKey(stage, type),
    chipInfo: (key) => {
      const item = parseItemKey(key);
      const n = ownedCount(o.save(), key);
      const ok = usableInStage(stage, type, item?.value);
      return { sub: n > 0 ? `×${n}` : '', emphasis: n > 0, dim: !ok, ...(ok ? {} : { title: UNUSABLE }) };
    },
    onPick: (key) => grid.select(key),
    detail: (key) => {
      stepper.update(view(key));
      return stepper.el;
    },
  });

  const popover = openPopover(o.host, o.anchor, grid.el, {
    title: `${CATALOG[type].label}を買う`,
    className: 'tray-buy-popover',
    prefer: () => 'above',
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      stepper.destroy();
      grid.destroy();
      o.onClose();
    },
  });

  return {
    update() {
      grid.update();
      popover.reposition();
    },
    close: popover.close,
  };
}
