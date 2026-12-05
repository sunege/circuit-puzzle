// 「交換」のポップアップ(T39): 選んだ部品の種類の手持ちの値と、最後の「在庫から選ぶ」(在庫の全部の値の格子)。
// まとまりのある部品(T120。トランジスタ)は、使える仲間の種類のチップ 1 段。
import { CATALOG } from '../../board/catalog';
import { formatValue, partItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { BoardState, PlacedPart } from '../../board/model';
import type { SaveData } from '../../game/progress';
import { isInventoryFree } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { openPopover } from '../popover';
import type { AnchorRect, Popover, PopoverOptions } from '../popover';
import { h } from '../dom';
import { partCostText } from '../trayStockModel';
import { canStow, familySwapTypes, lessonSwapKeys, handSwapKeys, swapChipInfo, swapChoice, swapTidyChipInfo } from '../swapModel';
import { valuesFixedByStage } from '../trayItems';
import { createSwapFamily, createSwapOwned } from './swapOwned';
import { createValueGrid } from '../valueGrid';

export interface SwapPopoverOptions extends Pick<PopoverOptions, 'prefer' | 'onPlace' | 'ignoreOutside' | 'onClose'> {
  host: HTMLElement;
  anchor(): AnchorRect | null;
  stage: StageDef;
  /** 見出し。なければ「抵抗 1 kΩ を交換」。置いた直後の「値を選ぶ」(T82)・「種類を選ぶ」(T120)で渡す。 */
  title?: string;
  /** 交換する部品(開いたときのもの)。 */
  part: PlacedPart;
  save(): SaveData;
  board(): BoardState;
  /** 値(まとまりの部品は種類)を選んだ。fromStock なら手持ちにない在庫の値なので、手持ちにも出す。ポップアップは閉じてから呼ぶ。 */
  onSwap(key: ItemKey, fromStock: boolean): void;
  /** 「手持ちを整える」で値を手持ちから在庫に戻す(盤の部品は変えない)。 */
  onStow(key: ItemKey): void;
}

export function openSwapPopover(o: SwapPopoverOptions): Popover {
  const current = partItemKey(o.part);
  const choice = (key: ItemKey) => swapChoice(o.save(), o.stage, o.board(), o.part, key);
  let grid: ReturnType<typeof createValueGrid> | null = null;
  const pick = (key: ItemKey): void => {
    const c = choice(key);
    if (c.kind === 'blocked') return;
    popover.close();
    if (c.kind !== 'current') o.onSwap(key, c.kind === 'stock');
  };
  const body = h('div', { class: 'swap-body' });
  const back = h('button', { class: 'swap-back', type: 'button' }, '‹ 手持ち');
  const showOwned = (tidy = false): void => {
    grid?.destroy();
    grid = null;
    back.remove();
    body.replaceChildren(
      createSwapOwned({
        type: o.part.type,
        keys: handSwapKeys(o.save(), o.stage, o.board(), o.part),
        chipInfo: (key) => swapChipInfo(choice(key)),
        onPick: pick,
        onStock: showStock,
        tidy,
        // 使える値が決まっている種類は手持ちを使わないので整えない
        ...(valuesFixedByStage(o.stage, o.part.type) ? {} : { onTidy: (on: boolean) => showOwned(on) }),
        tidyChipInfo: (key) => swapTidyChipInfo(choice(key)),
        canStow: (key) => canStow(choice(key)),
        onStow: (key) => {
          o.onStow(key);
          showOwned(true);
        },
      }),
    );
    popover.reposition();
  };
  const showStock = (): void => {
    grid = createValueGrid({
      type: o.part.type,
      lab: isInventoryFree(o.stage), // 実験室・自作の問題はコンデンサが 1 nF〜(T92・T108)
      selected: current,
      chipInfo: (key) => swapChipInfo(choice(key)),
      onPick: pick,
    });
    const cost = isInventoryFree(o.stage) ? '' : partCostText(o.part.type);
    body.replaceChildren(...(cost === '' ? [] : [h('p', { class: 'stock-cost' }, cost)]), grid.el);
    if (!isInventoryFree(o.stage)) popover.el.querySelector('.popover-head')?.prepend(back);
    popover.reposition();
  };
  const showLesson = (): void => {
    body.replaceChildren(
      createSwapOwned({
        type: o.part.type,
        keys: lessonSwapKeys(o.save(), o.stage, o.part),
        chipInfo: (key) => swapChipInfo(choice(key)),
        onPick: pick,
      }),
    );
    popover.reposition();
  };
  back.addEventListener('click', () => showOwned());
  const label = CATALOG[o.part.type].label;
  const title = o.title ?? (o.part.value === undefined ? `${label}を交換` : `${label} ${formatValue(o.part.type, o.part.value)} を交換`);
  const popover = openPopover(o.host, o.anchor, body, {
    title,
    className: 'swap-popover',
    prefer: o.prefer,
    onPlace: o.onPlace,
    ignoreOutside: o.ignoreOutside,
    onClose: () => {
      grid?.destroy();
      o.onClose?.();
    },
  });
  const family = familySwapTypes(o.save(), o.stage, o.part);
  if (family.length > 0) {
    body.replaceChildren(createSwapFamily({ types: family, chipInfo: (key) => swapChipInfo(choice(key)), onPick: pick }));
    popover.reposition();
  } else if (o.stage.lesson === true) showLesson(); // 単元の面は使える値のチップだけの 1 段(T176)
  else if (isInventoryFree(o.stage)) showStock(); // 実験室・自作の問題は手持ちの段を出さず、最初からすべての値の格子(T89・T108)
  else showOwned();
  return popover;
}
