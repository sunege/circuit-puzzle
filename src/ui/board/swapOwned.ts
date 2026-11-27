// 交換のポップアップの最初の段(T81): 手持ちの値のチップだけを折り返して並べ、下に「ショップ(ほかの値)」。
import type { ItemKey } from '../../board/items';
import { formatValue, parseItemKey } from '../../board/items';
import { CATALOG } from '../../board/catalog';
import type { PartType } from '../../board/model';
import { h } from '../dom';
import type { ValueGridChipInfo } from '../valueGrid';

export interface SwapOwnedOptions {
  type: PartType;
  keys: readonly ItemKey[];
  chipInfo(key: ItemKey): ValueGridChipInfo;
  onPick(key: ItemKey): void;
  onShop(): void;
}

export function createSwapOwned(o: SwapOwnedOptions): HTMLElement {
  const chips = o.keys.map((key) => {
    const info = o.chipInfo(key);
    const item = parseItemKey(key);
    const label = item?.value === undefined ? CATALOG[o.type].label : formatValue(o.type, item.value);
    const btn = h(
      'button',
      { class: 'vg-chip', type: 'button', 'data-key': key },
      h('span', { class: 'vg-chip-value' }, label),
      h('span', { class: 'vg-chip-sub' }, info.sub),
    );
    btn.classList.toggle('current', info.current === true);
    btn.classList.toggle('emphasis', info.emphasis === true);
    btn.disabled = info.disabled === true;
    if (info.title) btn.title = info.title;
    btn.addEventListener('click', () => o.onPick(key));
    return btn;
  });
  const shop = h('button', { class: 'swap-to-shop', type: 'button' }, '🛒 ショップ(ほかの値)');
  shop.addEventListener('click', o.onShop);
  return h(
    'div',
    { class: 'swap-owned' },
    h('div', { class: 'vg-chips swap-owned-chips' }, ...chips),
    o.keys.length <= 1 && o.keys[0] !== undefined && o.chipInfo(o.keys[0]).current ? h('p', { class: 'swap-owned-none' }, 'ほかの値は持っていません') : null,
    shop,
  );
}
