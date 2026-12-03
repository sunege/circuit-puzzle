// ホームの作業机(T186)。買った飾りを GOODS の順に並べ、押すと名前と一言をポップオーバーで出す。
import type { GoodDef } from '../../game/economy';
import type { SaveData } from '../../game/progress';
import { deskIcon } from '../deskIcons';
import { deskItems } from '../deskModel';
import { h } from '../dom';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import { gotoShop } from '../state';
import type { AppStore } from '../state';

export interface Desk {
  el: HTMLElement;
  render(save: SaveData): void;
  /** 開いている一言を閉じる(画面を離れるとき)。 */
  close(): void;
}

/** host はポップオーバーを置く箱(position: relative の画面)。 */
export function createDesk(store: AppStore, host: () => HTMLElement): Desk {
  const items = h('div', { class: 'desk-items' });
  const count = h('span', { class: 'desk-count' });
  const el = h('section', { class: 'desk', 'aria-label': '作業机' }, items, count);

  const empty = h('button', { class: 'desk-empty', type: 'button' }, 'ショップの「道具・飾り」で、机に飾る物を買えます');
  empty.addEventListener('click', () => gotoShop(store));

  let pop: Popover | null = null;
  let popId: string | null = null;
  const close = (): void => {
    pop?.close();
  };

  const openFact = (good: GoodDef, btn: HTMLElement): void => {
    const same = popId === good.id;
    close();
    if (same) return; // もう一度押すと閉じる
    popId = good.id;
    pop = openPopover(host(), () => btn.getBoundingClientRect(), h('p', { class: 'desk-fact' }, good.fact ?? good.note), {
      title: good.name,
      className: 'desk-popover',
      width: 280,
      ignoreOutside: (t) => items.contains(t),
      onClose: () => {
        pop = null;
        popId = null;
      },
    });
  };

  const itemButton = (good: GoodDef): HTMLElement => {
    const btn = h('button', { class: 'desk-item', type: 'button', 'aria-label': good.name, title: good.name }, deskIcon(good.id));
    btn.addEventListener('click', () => openFact(good, btn));
    return btn;
  };

  let shown: string | null = null; // 並べている飾りの id(同じなら描き直さない)
  const render = (save: SaveData): void => {
    const view = deskItems(save);
    const key = view.items.map((g) => g.id).join(',');
    if (key === shown) return;
    shown = key;
    // 開いている一言は、描き直したボタンの位置に置き直せないので閉じる
    close();
    if (view.items.length === 0) items.replaceChildren(empty);
    else items.replaceChildren(...view.items.map(itemButton));
    count.textContent = view.countText;
    el.classList.toggle('empty', view.items.length === 0);
  };
  render(store.getState().save);

  return { el, render, close };
}
