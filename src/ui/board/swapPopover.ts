// 「交換」のポップアップ(T39): 選んだ部品の種類の値の格子。手持ちの値は「×N」、持っていない値は値段。
import { CATALOG } from '../../board/catalog';
import { formatValue, partItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { BoardState, PlacedPart } from '../../board/model';
import type { SaveData } from '../../game/progress';
import type { StageDef } from '../../stages/types';
import { openPopover } from '../popover';
import type { AnchorRect, Popover, PopoverOptions } from '../popover';
import { swapChipInfo, swapChoice } from '../swapModel';
import { createValueGrid } from '../valueGrid';

export interface SwapPopoverOptions extends Pick<PopoverOptions, 'prefer' | 'onPlace' | 'ignoreOutside' | 'onClose'> {
  host: HTMLElement;
  anchor(): AnchorRect | null;
  stage: StageDef;
  /** 交換する部品(開いたときのもの)。 */
  part: PlacedPart;
  save(): SaveData;
  board(): BoardState;
  /** 値を選んだ。purchase なら先に 1 個買う。ポップアップは閉じてから呼ぶ。 */
  onSwap(key: ItemKey, purchase: boolean): void;
}

export function openSwapPopover(o: SwapPopoverOptions): Popover {
  const current = partItemKey(o.part);
  const choice = (key: ItemKey) => swapChoice(o.save(), o.stage, o.board(), o.part, key);
  const grid = createValueGrid({
    type: o.part.type,
    selected: current,
    chipInfo: (key) => swapChipInfo(choice(key)),
    onPick: (key) => {
      const c = choice(key);
      if (c.kind === 'blocked') return;
      popover.close();
      if (c.kind !== 'current') o.onSwap(key, c.kind === 'buy');
    },
  });
  const label = CATALOG[o.part.type].label;
  const title = o.part.value === undefined ? `${label}を交換` : `${label} ${formatValue(o.part.type, o.part.value)} を交換`;
  const popover = openPopover(o.host, o.anchor, grid.el, {
    title,
    className: 'swap-popover',
    prefer: o.prefer,
    onPlace: o.onPlace,
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      grid.destroy();
      o.onClose?.();
    },
  });
  return popover;
}
