// トレイの「＋ 在庫」: その種類の在庫の値の格子をポップアップに出し、マスを押すたびに手持ちに出す・しまうを切り替える。
import { CATALOG } from '../board/catalog';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import { openPopover } from './popover';
import type { AnchorRect } from './popover';
import { initialStockKey } from './trayModel';
import { partCostText, stockChipInfo, stockGuide } from './trayStockModel';
import { createValueGrid } from './valueGrid';

export interface TrayStockOptions {
  /** ポップアップを重ねる要素(play の画面)。 */
  host: HTMLElement;
  anchor(): AnchorRect | null;
  stage: StageDef;
  type: PartType;
  save(): SaveData;
  /** 手持ちに出す・しまうを切り替える(盤に置いた部品は変えない)。 */
  toggle(key: ItemKey): void;
  /** true を返す要素への pointerdown では閉じない(「＋ 在庫」のボタンと種類のボタン)。 */
  ignoreOutside?(target: Node): boolean;
  onClose(): void;
}

export interface TrayStock {
  /** 手持ちが変わったら描き直す。 */
  update(): void;
  close(): void;
}

export function openTrayStock(o: TrayStockOptions): TrayStock {
  const { stage, type } = o;
  const handCount = (): number => o.save().hand.filter((k) => parseItemKey(k)?.type === type).length;
  const cost = h('p', { class: 'stock-cost' }, partCostText(type));
  const guide = h('p', { class: 'stock-guide', role: 'status' });
  const grid = createValueGrid({
    type,
    selected: initialStockKey(stage, type),
    chipInfo: (key) => stockChipInfo(o.save(), stage, key),
    onPick: (key) => o.toggle(key),
  });
  grid.select(null); // 最初の桁だけ開き、どのマスも選んだ状態にはしない
  const body = h('div', { class: 'stock-body' }, cost.textContent ? cost : null, guide, grid.el);
  const syncGuide = (): void => {
    guide.textContent = stockGuide(stage, type, handCount());
    guide.hidden = guide.textContent === '';
  };
  syncGuide();

  const popover = openPopover(o.host, o.anchor, body, {
    title: `${CATALOG[type].label}の在庫`,
    className: 'tray-stock-popover',
    prefer: () => 'above',
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      grid.destroy();
      o.onClose();
    },
  });

  return {
    update() {
      syncGuide();
      grid.update();
      popover.reposition();
    },
    close: popover.close,
  };
}
