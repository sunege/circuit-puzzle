import { CATALOG } from '../../board/catalog';
import { formatValue, hasItemValue, itemKey, itemLabel, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { PartType } from '../../board/model';
import { PART_DEBUT_STAGE } from '../../game/economy';
import { buy, isCleared, isPurchasable, ownedCount, priceOf, sell } from '../../game/progress';
import { getStage } from '../../stages';
import type { StageDef } from '../../stages/types';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import { decadeIndexOf, decadeTabs, initialShopType, ownedChipText, ownedGroups, SHOP_TYPES, usableInStage } from '../shopModel';
import { leaveShop, updateSave } from '../state';
import type { MountScreen } from '../state';
import { symbolIcon } from '../tray';

// T33: 種類のタブ → 桁のタブ → 値のチップで品物を選び、下の帯で買う・売る。手持ちの欄から選んで売れる。

const UNUSABLE = 'この面では使えません';

function debutOf(type: PartType): number {
  return (PART_DEBUT_STAGE as Record<string, number>)[type] ?? 0;
}

export const mountShop: MountScreen = (root, store) => {
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '戻る' }, '←');
  back.addEventListener('click', () => leaveShop(store));
  const coins = createCoinChip(store.getState().save.coins);

  const fromId = store.getState().shopFrom;
  const stage: StageDef | null = fromId === null ? null : getStage(fromId);

  // 画面の状態: 開いている種類、種類ごとの桁のタブ、種類ごとの選んだ品物。
  let type: PartType = initialShopType(store.getState().save, stage);
  const decade = new Map<PartType, number>();
  const selected = new Map<PartType, ItemKey>();
  for (const t of SHOP_TYPES) {
    const def = CATALOG[t].defaultValue;
    decade.set(t, def === undefined ? 0 : decadeIndexOf(t, def));
    if (!hasItemValue(t)) selected.set(t, t);
  }
  // 面から来たときは、最初の種類でその面で使える最初の値を選んでおく。
  if (stage && hasItemValue(type)) {
    const v = (CATALOG[type].candidates ?? []).find((x) => usableInStage(stage, type, x));
    if (v !== undefined) select(itemKey(type, v));
  }

  function select(key: ItemKey): void {
    const item = parseItemKey(key);
    if (!item) return;
    type = item.type;
    selected.set(item.type, key);
    if (item.value !== undefined) decade.set(item.type, decadeIndexOf(item.type, item.value));
  }

  const usable = (t: PartType, value: number | undefined): boolean => !stage || usableInStage(stage, t, value);

  // ---- 種類のタブ ----
  const typeTabs = SHOP_TYPES.map((t) => {
    const lock = h('span', { class: 'shop-lock-mark', 'aria-hidden': 'true' }, '🔒');
    const btn = h(
      'button',
      { class: 'shop-type', type: 'button', 'data-type': t, role: 'tab' },
      symbolIcon(t),
      h('span', { class: 'shop-type-name' }, CATALOG[t].label),
      lock,
    );
    btn.addEventListener('click', () => {
      type = t;
      render();
    });
    return { t, btn, lock };
  });
  const typeNav = h('nav', { class: 'shop-types', role: 'tablist', 'aria-label': '素子の種類' }, ...typeTabs.map((x) => x.btn));

  // ---- 値のパネル ----
  const panel = h('section', { class: 'shop-panel' });

  function renderPanel(): void {
    const save = store.getState().save;
    panel.replaceChildren();
    if (!isCleared(save, debutOf(type))) {
      panel.append(h('p', { class: 'shop-locked' }, `🔒 面 ${debutOf(type)} をクリアすると解放`));
      return;
    }
    const tabs = decadeTabs(type);
    if (tabs.length === 0) {
      panel.append(h('p', { class: 'shop-plain' }, `${CATALOG[type].label}は値を選ばずに買えます。`));
      return;
    }
    const di = Math.min(decade.get(type) ?? 0, tabs.length - 1);
    if (tabs.length > 1) {
      const row = h('div', { class: 'shop-decades', role: 'tablist', 'aria-label': '桁' });
      tabs.forEach((tab, i) => {
        const b = h('button', { class: 'shop-decade', type: 'button', role: 'tab', 'aria-selected': String(i === di) }, tab.label);
        b.addEventListener('click', () => {
          decade.set(type, i);
          renderPanel();
        });
        row.append(b);
      });
      panel.append(row);
    }
    const values = tabs[di]?.values ?? [];
    const chosen = selected.get(type);
    const grid = h('div', { class: 'shop-chips' });
    let dimmed = false;
    for (const v of values) {
      const key = itemKey(type, v);
      const n = ownedCount(save, key);
      const ok = usable(type, v);
      if (!ok) dimmed = true;
      const chip = h(
        'button',
        { class: 'shop-chip', type: 'button', 'data-key': key, 'aria-pressed': String(key === chosen) },
        h('span', { class: 'shop-chip-value' }, formatValue(type, v)),
        h('span', { class: 'shop-chip-count' }, n > 0 ? `×${n}` : ''),
      );
      chip.classList.toggle('owned', n > 0);
      chip.classList.toggle('unusable', !ok);
      if (!ok) chip.title = UNUSABLE;
      chip.addEventListener('click', () => {
        select(key);
        render();
      });
      grid.append(chip);
    }
    if (dimmed && stage) panel.append(h('p', { class: 'shop-dim-note' }, `薄い値は面 ${stage.id} では使えません(買うことはできます)。`));
    panel.append(grid);
  }

  // ---- 手持ちの欄 ----
  const owned = h('div', { class: 'shop-owned-list' });

  function renderOwned(): void {
    const save = store.getState().save;
    const groups = ownedGroups(save);
    owned.replaceChildren();
    if (groups.length === 0) {
      owned.append(h('p', { class: 'shop-owned-empty' }, '何も持っていません。'));
      return;
    }
    for (const g of groups) {
      const chips = g.items.map((it) => {
        const b = h(
          'button',
          { class: 'shop-owned-chip', type: 'button', 'data-key': it.key, 'aria-pressed': String(selected.get(g.type) === it.key && type === g.type) },
          ownedChipText(g.type, it.value, it.count),
        );
        b.classList.toggle('unusable', !usable(g.type, it.value));
        b.addEventListener('click', () => {
          select(it.key);
          render();
        });
        return b;
      });
      owned.append(
        h('div', { class: 'shop-owned-row', 'data-type': g.type }, h('span', { class: 'shop-owned-type' }, CATALOG[g.type].label), h('span', { class: 'shop-owned-chips' }, ...chips)),
      );
    }
  }

  // ---- 下の帯(作り直さない。連打できるように) ----
  const bandText = h('span', { class: 'shop-band-text' });
  const bandNote = h('span', { class: 'shop-band-note' });
  const buyBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '買う');
  const sellBtn = h('button', { class: 'btn', type: 'button' }, '売る');
  buyBtn.addEventListener('click', () => {
    const key = selected.get(type);
    if (key && !buyBtn.disabled) updateSave(store, (s) => buy(s, key));
  });
  sellBtn.addEventListener('click', () => {
    const key = selected.get(type);
    if (key && !sellBtn.disabled) updateSave(store, (s) => sell(s, key));
  });
  const band = h('div', { class: 'shop-band' }, h('span', { class: 'shop-band-info' }, bandText, bandNote), h('span', { class: 'shop-actions' }, buyBtn, sellBtn));

  function renderBand(): void {
    const save = store.getState().save;
    const price = priceOf(type) ?? 0;
    const key = selected.get(type);
    const open = isCleared(save, debutOf(type));
    if (!key) {
      bandText.textContent = `${CATALOG[type].label} ・ ${price} コイン`;
      bandNote.textContent = open ? '値を選んでください' : `面 ${debutOf(type)} をクリアすると解放`;
      buyBtn.disabled = true;
      sellBtn.disabled = true;
      return;
    }
    const n = ownedCount(save, key);
    bandText.textContent = `${itemLabel(key)} ・ ${price} コイン ・ 手持ち ${n}`;
    const item = parseItemKey(key);
    const purchasable = isPurchasable(save, key);
    bandNote.textContent = !purchasable ? `面 ${debutOf(type)} をクリアすると解放` : item && !usable(item.type, item.value) ? UNUSABLE : '';
    buyBtn.disabled = !purchasable || save.coins < price;
    sellBtn.disabled = !purchasable || n <= 0;
  }

  function renderTypes(): void {
    const save = store.getState().save;
    for (const x of typeTabs) {
      const open = isCleared(save, debutOf(x.t));
      x.btn.setAttribute('aria-selected', String(x.t === type));
      x.btn.classList.toggle('locked', !open);
      x.lock.hidden = open;
      x.btn.title = open ? '' : `面 ${debutOf(x.t)} をクリアすると解放`;
    }
  }

  function render(): void {
    renderTypes();
    renderPanel();
    renderOwned();
    renderBand();
  }

  const screen = h(
    'div',
    { class: 'screen shop' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, 'ショップ'), coins.el),
    h(
      'div',
      { class: 'shop-body' },
      h('p', { class: 'shop-intro' }, '買った素子はすべての面で使えます。ただし面ごとに置ける数の上限があります。'),
      typeNav,
      panel,
      h('section', { class: 'shop-owned' }, h('h2', { class: 'shop-owned-head' }, '手持ち'), owned),
      h('p', { class: 'shop-foot' }, '買った素子は同じ値段で売り戻せます。'),
    ),
    band,
  );
  root.append(screen);
  render();

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    render();
  });
  return () => {
    unsubscribe();
    screen.remove();
  };
};
