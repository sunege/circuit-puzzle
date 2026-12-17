// 「交換」のポップアップ(T39): 「★ お気に入り」「すべて」の 2 つのタブ(T252。値のある種類)。
// まとまりのある部品(T120。トランジスタ)は、使える仲間の種類のチップ 1 段。
import { CATALOG } from '../../board/catalog';
import { formatValue, partItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { BoardState, PlacedPart } from '../../board/model';
import { isFavorite } from '../../game/progress';
import type { SaveData } from '../../game/progress';
import { isInventoryFree } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { openPopover } from '../popover';
import type { AnchorRect, Popover, PopoverOptions } from '../popover';
import { h } from '../dom';
import { favoriteChipInfo, partCostText } from '../trayStockModel';
import { familySwapTypes, favoriteSwapKeys, lessonSwapKeys, swapChipInfo, swapChoice } from '../swapModel';
import { lastSwapTab, setLastSwapTab } from '../lastUsed';
import type { SwapTab } from '../lastUsed';
import { valuesFixedByStage } from '../trayItems';
import { createSwapFamily, createSwapOwned } from './swapOwned';
import { createValueGrid } from '../valueGrid';

export interface SwapPopoverOptions extends Pick<PopoverOptions, 'prefer' | 'over' | 'onPlace' | 'ignoreOutside' | 'onClose'> {
  host: HTMLElement;
  anchor(): AnchorRect | null;
  stage: StageDef;
  /** 見出し。なければ「抵抗 1 kΩ を交換」(遅延は「遅延 300 ms を調整」)。置いた直後の「値を選ぶ」(T82)・「種類を選ぶ」(T120)で渡す。 */
  title?: string;
  /** 交換する部品(開いたときのもの)。 */
  part: PlacedPart;
  save(): SaveData;
  board(): BoardState;
  /** 値(まとまりの部品は種類)を選んだ。ポップアップは閉じてから呼ぶ。 */
  onSwap(key: ItemKey): void;
  /** 「★ を編集」の格子で、★ を付ける・外す(盤の部品は変えない)。 */
  toggleFavorite(key: ItemKey): void;
}

export function openSwapPopover(o: SwapPopoverOptions): Popover {
  const current = partItemKey(o.part);
  const choice = (key: ItemKey) => swapChoice(o.save(), o.stage, o.board(), o.part, key);
  let grid: ReturnType<typeof createValueGrid> | null = null;
  const pick = (key: ItemKey): void => {
    const c = choice(key);
    if (c.kind === 'blocked') return;
    popover.close();
    if (c.kind !== 'current') o.onSwap(key);
  };
  const body = h('div', { class: 'swap-body' });
  const free = isInventoryFree(o.stage);
  const tabButton = (tab: SwapTab, label: string, active: SwapTab): HTMLButtonElement => {
    const b = h('button', { class: 'swap-tab', type: 'button', 'aria-pressed': String(tab === active) }, label);
    b.addEventListener('click', () => {
      setLastSwapTab(tab);
      showTab(tab);
    });
    return b;
  };
  const tabRow = (active: SwapTab): HTMLElement =>
    h('div', { class: 'swap-tabs', role: 'group', 'aria-label': '値の選び方' }, tabButton('favorite', '★ お気に入り', active), tabButton('all', 'すべて', active));
  /** この種類で使える ★ の値(今の値は数えない)があるか。 */
  const hasFavorite = (): boolean => favoriteSwapKeys(o.save(), o.stage, o.board(), o.part).some((k) => k !== current);
  const showTab = (tab: SwapTab): void => {
    grid?.destroy();
    grid = null;
    done.remove();
    if (tab === 'favorite') {
      const keys = favoriteSwapKeys(o.save(), o.stage, o.board(), o.part);
      body.replaceChildren(
        tabRow(tab),
        createSwapOwned({
          type: o.part.type,
          lab: free,
          keys,
          chipInfo: (key) => swapChipInfo(choice(key)),
          onPick: pick,
          onTidy: showEdit,
          ...(hasFavorite() ? {} : { note: '★ はまだありません。「★ を編集」で付けられます' }),
        }),
      );
    } else {
      grid = createValueGrid({
        type: o.part.type,
        lab: free, // 実験室・自作の問題はコンデンサが 1 nF〜(T92・T108)
        selected: current,
        chipInfo: (key) => swapChipInfo(choice(key), isFavorite(o.save(), key, o.stage.lab === true)),
        onPick: pick,
      });
      const cost = free ? '' : partCostText(o.part.type);
      body.replaceChildren(tabRow(tab), ...(cost === '' ? [] : [h('p', { class: 'stock-cost' }, cost)]), grid.el);
    }
    popover.reposition();
  };
  /** 「★ を編集」: 在庫の全部の値の ★ のトグルの格子。押しても格子は作り直さず、桁のタブも動かない。 */
  const showEdit = (): void => {
    grid?.destroy();
    grid = createValueGrid({
      type: o.part.type,
      lab: free,
      selected: current,
      chipInfo: (key) => favoriteChipInfo(o.save(), o.stage, key, current),
      onPick: (key) => {
        o.toggleFavorite(key);
        grid?.update();
      },
    });
    grid.select(null);
    body.replaceChildren(h('p', { class: 'stock-guide' }, '押した値に ★ を付けたり外したりします'), grid.el);
    popover.el.querySelector('.popover-head')?.prepend(done);
    popover.reposition();
  };
  const showLesson = (): void => {
    body.replaceChildren(
      createSwapOwned({
        type: o.part.type,
        keys: lessonSwapKeys(o.save(), o.stage, o.part),
        flat: o.stage.kit !== undefined,
        chipInfo: (key) => swapChipInfo(choice(key)),
        onPick: pick,
      }),
    );
    popover.reposition();
  };
  const done = h('button', { class: 'swap-back', type: 'button' }, '完了');
  done.addEventListener('click', () => showTab('favorite'));
  const label = CATALOG[o.part.type].label;
  // 遅延の IC は値で遅れの長さを選ぶので「調整」(ツールバーの「⚙ 調整」と同じ。ゲート 55 の要望)
  const verb = o.part.type === 'delay' ? '調整' : '交換';
  const title = o.title ?? (o.part.value === undefined ? `${label}を${verb}` : `${label} ${formatValue(o.part.type, o.part.value)} を${verb}`);
  const popover = openPopover(o.host, o.anchor, body, {
    title,
    className: 'swap-popover',
    prefer: o.prefer,
    over: o.over,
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
  } else if (o.stage.lesson === true || o.stage.kit !== undefined || (!free && valuesFixedByStage(o.stage, o.part.type))) showLesson(); // 単元の面・部品セットの面(T258)・使える値が決まっている種類(実験室は除く)は使える値のチップだけの 1 段(T176)
  else showTab(lastSwapTab() === 'favorite' && !hasFavorite() ? 'all' : lastSwapTab()); // ★ がなければ「すべて」
  return popover;
}
