import { PART_TYPES } from '../../board/catalog';
import { defaultItemKey, itemLabel } from '../../board/items';
import type { PartType } from '../../board/model';
import { PART_DEBUT_STAGE, PRICES } from '../../game/economy';
import { buy, isPurchasable, ownedCount, sell } from '../../game/progress';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import { leaveShop, updateSave } from '../state';
import type { MountScreen } from '../state';
import { symbolIcon } from '../tray';

const SHOP_TYPES: PartType[] = PART_TYPES.filter((t) => t in PRICES);

// T31 の暫定: 種類ごとに既定の値の品物(抵抗 1 kΩ など)を売り買いする。値を選んで買う画面は T33。

export const mountShop: MountScreen = (root, store) => {
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '戻る' }, '←');
  back.addEventListener('click', () => leaveShop(store));
  const coins = createCoinChip(store.getState().save.coins);

  const rows = SHOP_TYPES.map((type) => {
    const price = (PRICES as Record<string, number>)[type];
    const key = defaultItemKey(type);
    const buyBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '買う');
    const sellBtn = h('button', { class: 'btn', type: 'button' }, '売る');
    buyBtn.addEventListener('click', () => updateSave(store, (s) => buy(s, key)));
    sellBtn.addEventListener('click', () => updateSave(store, (s) => sell(s, key)));
    const have = h('span', { class: 'shop-have' });
    const note = h('span', { class: 'shop-note' });
    const li = h(
      'li',
      { class: 'shop-item', 'data-type': type },
      symbolIcon(type),
      h(
        'span',
        { class: 'shop-info' },
        h('span', { class: 'shop-name' }, itemLabel(key)),
        h('span', { class: 'shop-price' }, `${price} コイン`),
        have,
        note,
      ),
      h('span', { class: 'shop-actions' }, buyBtn, sellBtn),
    );
    const update = (): void => {
      const save = store.getState().save;
      const open = isPurchasable(save, key);
      const n = ownedCount(save, key);
      li.classList.toggle('locked', !open);
      have.textContent = `手持ち ${n} 個`;
      note.textContent = open ? '' : `面 ${(PART_DEBUT_STAGE as Record<string, number>)[type]} をクリアすると解放`;
      note.hidden = open;
      (buyBtn.parentElement as HTMLElement).hidden = !open;
      buyBtn.disabled = !open || save.coins < price;
      sellBtn.disabled = !open || n <= 0;
    };
    update();
    return { li, update };
  });

  const screen = h(
    'div',
    { class: 'screen shop' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, 'ショップ'), coins.el),
    h('p', { class: 'shop-intro' }, '買った素子はすべての面で使えます。ただし面ごとに置ける数の上限があります。'),
    h('ul', { class: 'shop-list' }, ...rows.map((r) => r.li)),
    h('p', { class: 'shop-foot' }, '買った素子は同じ値段で売り戻せます。'),
  );
  root.append(screen);

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    for (const r of rows) r.update();
  });
  return () => {
    unsubscribe();
    screen.remove();
  };
};
