import { CATALOG } from '../../board/catalog';
import { formatValue, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { PlacedPart } from '../../board/model';
import { h } from '../dom';
import type { SwapOption } from '../placement';

/**
 * 操作パネルに出す選択中のもの。部品か配線(配線は回せない)。
 * swaps は「交換」で差し替えられる品物(値のない部品は null で「交換」を出さない。空なら無効)。
 */
export type OpBarTarget = { kind: 'part'; part: PlacedPart; swaps: SwapOption[] | null } | { kind: 'wire' };

export interface OpBarHandlers {
  onRotate(): void;
  onDelete(): void;
  onClose(): void;
  /** 「交換」の一覧で品物を選んだ。 */
  onSwap(key: ItemKey): void;
}

export interface OpBar {
  /** 操作パネル(`.edit-panel`)。トレイの場所(`.tray`)に入れる。表示の切り替えは親の `.editing` で行う。 */
  el: HTMLElement;
  /** 選択中のものを表示する。null なら中身を空にする(パネル自体は親が隠す)。交換の一覧は閉じる。 */
  show(target: OpBarTarget | null): void;
  /** 操作できなかった理由を一時的に出す。 */
  notice(message: string): void;
  destroy(): void;
}

const NO_SWAP_TEXT = 'ほかの値を持っていません';

/** 「抵抗 10 kΩ」のような部品名と値。 */
function partTitle(part: PlacedPart): string {
  const label = CATALOG[part.type].label;
  const value = formatValue(part.type, part.value);
  return value ? `${label} ${value}` : label;
}

/**
 * 選択中の部品・配線の操作パネル。
 * 1 行目: 部品名と値・値のスライダ(`valueEl`。`adjustable` の部品だけ)・「交換」。
 * 2 行目: 回転・削除・選択をやめる。「交換」を押している間は、差し替えられる値のチップの一覧(横スクロール)。
 */
export function createOpBar(handlers: OpBarHandlers, valueEl: HTMLElement): OpBar {
  const name = h('span', { class: 'opbar-name' });
  const swap = h('button', { class: 'btn opbar-swap', type: 'button', 'aria-expanded': 'false' }, '交換');
  const noSwap = h('span', { class: 'opbar-noswap', hidden: '' }, NO_SWAP_TEXT);
  const rotate = h('button', { class: 'btn', type: 'button', 'aria-label': '回転' }, '↻ 回転');
  const del = h('button', { class: 'btn', type: 'button', 'aria-label': '削除' }, '削除');
  const close = h('button', { class: 'btn', type: 'button', 'aria-label': '選択をやめる' }, '✕ 選択をやめる');
  const swapList = h('div', { class: 'swap-list', role: 'group', 'aria-label': '差し替える値' });
  const swapCancel = h('button', { class: 'btn swap-cancel', type: 'button' }, 'やめる');
  const el = h(
    'div',
    { class: 'edit-panel' },
    h('div', { class: 'edit-row' }, name, valueEl, noSwap, swap),
    h('div', { class: 'edit-row edit-actions' }, rotate, del, close),
    h('div', { class: 'edit-row swap-row' }, swapList, swapCancel),
  );
  rotate.addEventListener('click', () => handlers.onRotate());
  del.addEventListener('click', () => handlers.onDelete());
  close.addEventListener('click', () => handlers.onClose());

  const setSwapping = (on: boolean): void => {
    el.classList.toggle('swapping', on);
    swap.setAttribute('aria-expanded', String(on));
  };
  swap.addEventListener('click', () => setSwapping(!el.classList.contains('swapping')));
  swapCancel.addEventListener('click', () => setSwapping(false));

  const showSwaps = (swaps: SwapOption[] | null): void => {
    swap.hidden = swaps === null;
    swap.disabled = swaps === null || swaps.length === 0;
    noSwap.hidden = swaps === null || swaps.length > 0;
    swap.setAttribute('aria-label', swap.disabled ? `交換(${NO_SWAP_TEXT})` : '交換(手持ちの別の値に差し替える)');
    swapList.replaceChildren(
      ...(swaps ?? []).map((o) => {
        const item = parseItemKey(o.key);
        const text = item ? `${formatValue(item.type, item.value)} ×${o.left}` : o.key;
        const chip = h('button', { class: 'btn swap-chip', type: 'button', 'data-key': o.key }, text);
        chip.addEventListener('click', () => handlers.onSwap(o.key));
        return chip;
      }),
    );
  };

  let base = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return {
    el,
    show(target) {
      clearTimer();
      setSwapping(false);
      el.classList.remove('noticing');
      if (!target) {
        base = '';
        name.textContent = '';
        name.classList.remove('warn');
        showSwaps(null);
        return;
      }
      rotate.hidden = target.kind === 'wire';
      if (target.kind === 'wire') {
        base = '配線';
        showSwaps(null);
      } else {
        base = partTitle(target.part);
        showSwaps(target.swaps);
      }
      name.textContent = base;
      name.classList.remove('warn');
    },
    notice(message) {
      clearTimer();
      name.textContent = message;
      name.classList.add('warn');
      el.classList.add('noticing'); // 理由を出す間はスライダ・交換を隠して名前欄を広げる
      timer = setTimeout(() => {
        name.textContent = base;
        name.classList.remove('warn');
        el.classList.remove('noticing');
        timer = undefined;
      }, 1600);
    },
    destroy: clearTimer,
  };
}
