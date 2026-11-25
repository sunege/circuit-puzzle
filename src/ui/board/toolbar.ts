import { formatValue, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { PlacedPart } from '../../board/model';
import { h } from '../dom';
import type { SwapOption } from '../placement';
import type { Rect } from './geometry';
import { placeToolbar } from './toolbarPlace';

/**
 * ツールバーに出す選択中のもの。部品か配線(配線は削除だけ)。
 * swaps は「交換」で差し替えられる品物(値のない部品は null で「交換」を出さない。空なら無効)。
 */
export type ToolbarTarget = { kind: 'part'; part: PlacedPart; swaps: SwapOption[] | null } | { kind: 'wire' };

/** ツールバーのボタン 1 つ。並べる順に渡す(T45 の「調整」もこの形で足す)。 */
export interface ToolbarAction {
  /** `data-action` に入れる名前。 */
  id: string;
  icon: string;
  label: string;
  /** このボタンを出すか。 */
  visible(target: ToolbarTarget): boolean;
  /** 押せないとき、その理由(title・aria-label に添える)。押せるなら null。 */
  disabledReason?(target: ToolbarTarget): string | null;
  onClick(target: ToolbarTarget): void;
}

export interface PartToolbar {
  /** `.part-toolbar`。`.board-area` の中に入れる(絶対配置)。 */
  el: HTMLElement;
  /** 選択中のものを表示する。null なら隠す。交換の一覧は閉じる。 */
  show(target: ToolbarTarget | null): void;
  /**
   * 置き直す。anchor は選んだ部品の枠(表示領域の画面 px)、area は表示領域の大きさ、avoid は重ねない長方形。
   * anchor が null・表示領域の外なら隠す。
   */
  place(anchor: Rect | null, area: { w: number; h: number }, avoid: readonly Rect[]): void;
  /** ドラッグ中・パン中などに一時的に隠す(場所は取ったまま)。 */
  conceal(on: boolean): void;
  /** 交換の一覧の開閉。 */
  toggleSwaps(open?: boolean): void;
  destroy(): void;
}

export const NO_SWAP_TEXT = 'ほかの値を持っていません';

/**
 * 選んだ部品・配線のすぐ横に出す小さなツールバー。
 * ボタン(44 px 角のアイコン + 小さな文字)を 1 行に並べ、「交換」を押している間はその下に差し替えられる値のチップの一覧(横スクロール)を出す。
 * 位置は `place` で決める(上に入らなければ下、左右・避ける長方形は内側へ)。
 */
export function createPartToolbar(actions: readonly ToolbarAction[], onSwap: (key: ItemKey) => void): PartToolbar {
  let target: ToolbarTarget | null = null;
  let lastPlace: { anchor: Rect | null; area: { w: number; h: number }; avoid: readonly Rect[] } | null = null;

  const buttons = actions.map((a) => {
    const button = h(
      'button',
      { class: 'tool-btn', type: 'button', 'data-action': a.id, 'aria-label': a.label },
      h('span', { class: 'tool-icon', 'aria-hidden': 'true' }, a.icon),
      h('span', { class: 'tool-label' }, a.label),
    );
    button.addEventListener('click', () => {
      if (target) a.onClick(target);
    });
    return { action: a, button };
  });
  const row = h('div', { class: 'tool-row', role: 'toolbar', 'aria-label': '選んだ部品の操作' }, ...buttons.map((b) => b.button));
  const swapList = h('div', { class: 'swap-list', role: 'group', 'aria-label': '差し替える値' });
  const swapRow = h('div', { class: 'swap-row', hidden: '' }, swapList);
  const el = h('div', { class: 'part-toolbar', hidden: '' }, row, swapRow);

  const swapButton = (): HTMLButtonElement | undefined => buttons.find((b) => b.action.id === 'swap')?.button;

  const relayout = (): void => {
    if (!lastPlace || el.hidden) return;
    const { anchor, area, avoid } = lastPlace;
    const spot = anchor ? placeToolbar(anchor, { w: el.offsetWidth, h: el.offsetHeight }, area, avoid) : null;
    el.classList.toggle('offscreen', spot === null);
    if (!spot) return;
    el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`;
    el.dataset.side = spot.side;
  };

  const toggleSwaps = (open?: boolean): void => {
    const on = open ?? swapRow.hidden;
    swapRow.hidden = !on;
    swapButton()?.setAttribute('aria-expanded', String(on));
    relayout();
  };

  const showSwaps = (swaps: SwapOption[] | null): void => {
    swapList.replaceChildren(
      ...(swaps ?? []).map((o) => {
        const item = parseItemKey(o.key);
        const text = item ? `${formatValue(item.type, item.value)} ×${o.left}` : o.key;
        const chip = h('button', { class: 'btn swap-chip', type: 'button', 'data-key': o.key }, text);
        chip.addEventListener('click', () => onSwap(o.key));
        return chip;
      }),
    );
  };

  return {
    el,
    show(next) {
      target = next;
      swapRow.hidden = true;
      el.hidden = next === null;
      if (!next) return;
      for (const { action, button } of buttons) {
        button.hidden = !action.visible(next);
        const reason = action.disabledReason?.(next) ?? null;
        button.disabled = reason !== null;
        button.title = reason ?? action.label;
        button.setAttribute('aria-label', reason ? `${action.label}(${reason})` : action.label);
      }
      swapButton()?.setAttribute('aria-expanded', 'false');
      showSwaps(next.kind === 'part' ? next.swaps : null);
      relayout();
    },
    place(anchor, area, avoid) {
      lastPlace = { anchor, area, avoid };
      relayout();
    },
    conceal(on) {
      el.classList.toggle('concealed', on);
    },
    toggleSwaps,
    destroy() {
      el.remove();
    },
  };
}
