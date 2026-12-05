import { CATALOG } from '../../board/catalog';
import { hasItemValue, itemKey, parseItemKey } from '../../board/items';
import type { ItemKey } from '../../board/items';
import type { PartType } from '../../board/model';
import type { SaveData } from '../../game/progress';
import { debutStageOf, isCleared, priceOf } from '../../game/progress';
import { buy, isPurchasable, ownedCount, sell } from '../handBridge';
import { getStage } from '../../stages';
import { displayNo } from '../../stages/worlds';
import { isInventoryFree } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import { sellableCount } from '../trayModel';
import { initialShopType, ownedChipText, ownedGroups, SHOP_TYPES, usableInStage } from '../shopModel';
import { leaveShop, updateSave } from '../state';
import type { MountScreen } from '../state';
import { symbolIcon } from '../tray';
import { createValueGrid } from '../valueGrid';
import type { ValueGrid } from '../valueGrid';
import { createGoodsShelf } from './shopGoods';
import { createShopStepper } from './shopStepper';
import type { StepperView } from './shopStepper';

// T33: 種類のタブ → 桁のタブ → 値のチップで品物を選ぶ。T37: 選んだチップの行の下の −/＋ で、押すたびに売り買いする。
// 手持ちの欄のチップを押すと、その品物を選んだ状態にする。

const UNUSABLE = 'この面では使えません';

function debutOf(type: PartType): number {
  return debutStageOf(type) ?? 0;
}

const typeOpen = (save: SaveData, t: PartType): boolean => save.debugUnlockAll === true || isCleared(save, debutOf(t));

export const mountShop: MountScreen = (root, store) => {
  const fromId = store.getState().shopFrom;
  const stage: StageDef | null = fromId === null ? null : getStage(fromId);
  const backLabel = !stage ? '戻る' : stage.lab ? '実験室に戻る' : stage.custom ? '問題に戻る' : `面 ${displayNo(stage.id)} に戻る`;
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': backLabel }, '←');
  back.addEventListener('click', () => leaveShop(store));
  const coins = createCoinChip(store.getState().save.coins);

  // 面から来たとき(play が残っている)は、今の盤面に置いた品物を売れない(T80)。実験室の部品は手持ちを使わないので数えない(T89)。
  const sellableOf = (key: ItemKey): number => {
    const s = store.getState();
    return s.play && !(stage && isInventoryFree(stage)) ? sellableCount(s.save, s.play.history.present, key) : ownedCount(s.save, key);
  };
  const placedOf = (key: ItemKey): number => ownedCount(store.getState().save, key) - sellableOf(key);

  // 画面の状態: 開いている種類、種類ごとの選んだ品物(桁のタブは値の格子が持つ)。値のない種類は最初から選んでおく。
  let type: PartType = initialShopType(store.getState().save, stage);
  let goodsOpen = false; // 「道具・飾り」のタブ(T185)
  const selected = new Map<PartType, ItemKey>();
  for (const t of SHOP_TYPES) if (!hasItemValue(t)) selected.set(t, t);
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
      goodsOpen = false;
      render();
    });
    return { t, btn, lock };
  });
  const goodsTab = h(
    'button',
    { class: 'shop-type shop-type-goods', type: 'button', role: 'tab' },
    h('span', { class: 'shop-goods-icon', 'aria-hidden': 'true' }, '🎨'),
    h('span', { class: 'shop-type-name' }, '道具・飾り'),
  );
  goodsTab.addEventListener('click', () => {
    goodsOpen = true;
    render();
  });
  const shelf = createGoodsShelf(store);
  const typeNav = h('nav', { class: 'shop-types', role: 'tablist', 'aria-label': '素子の種類' }, ...typeTabs.map((x) => x.btn), goodsTab);

  // ---- 値のパネル(値の格子。種類か解放の状態が変わったときだけ作り直す) ----
  const panel = h('section', { class: 'shop-panel' });
  const dimNote = h('p', { class: 'shop-dim-note' });
  const stepper = createShopStepper((key, n) => {
    updateSave(store, (s) => {
      let next = s;
      for (let i = 0; i < Math.abs(n); i++) next = n > 0 ? buy(next, key) : sell(next, key);
      return next;
    });
  });
  let grid: ValueGrid | null = null;
  let panelOf = '';

  function stepperView(key: ItemKey): StepperView {
    const save = store.getState().save;
    const item = parseItemKey(key);
    const purchasable = isPurchasable(save, key);
    const placed = placedOf(key);
    const notes: string[] = [];
    if (!purchasable) notes.push(`面 ${displayNo(debutOf(type))} をクリアすると解放`);
    else if (item && !usable(item.type, item.value)) notes.push(UNUSABLE);
    if (placed > 0) notes.push(`盤上の ${placed} 個は売れません`);
    return { key, price: priceOf(type) ?? 0, coins: save.coins, owned: ownedCount(save, key), sellable: sellableOf(key), purchasable, note: notes.join(' ・ ') };
  }

  function renderPanel(): void {
    const save = store.getState().save;
    if (goodsOpen) {
      if (panelOf !== 'goods') {
        panelOf = 'goods';
        grid?.destroy();
        grid = null;
        panel.replaceChildren(shelf.el);
      }
      shelf.render();
      return;
    }
    const open = typeOpen(save, type);
    const id = `${type}:${String(open)}`;
    if (id === panelOf && grid) {
      grid.select(selected.get(type) ?? null);
      return;
    }
    panelOf = id;
    grid?.destroy();
    grid = null;
    panel.replaceChildren();
    if (!open) {
      panel.append(h('p', { class: 'shop-locked' }, `🔒 面 ${displayNo(debutOf(type))} をクリアすると解放`));
      return;
    }
    const t = type;
    grid = createValueGrid({
      type: t,
      selected: selected.get(t) ?? null,
      chipInfo: (key) => {
        const item = parseItemKey(key);
        const n = ownedCount(store.getState().save, key);
        const ok = usable(t, item?.value);
        return { sub: n > 0 ? `×${n}` : '', emphasis: n > 0, dim: !ok, ...(ok ? {} : { title: UNUSABLE }) };
      },
      onPick: (key) => {
        select(key);
        render();
      },
      detail: (key) => {
        stepper.update(stepperView(key));
        return stepper.el;
      },
    });
    const dimmed = stage !== null && hasItemValue(t) && (CATALOG[t].candidates ?? []).some((v) => !usable(t, v));
    dimNote.textContent = stage ? `薄い値は面 ${displayNo(stage.id)} では使えません(買うことはできます)。` : '';
    if (dimmed) panel.append(dimNote);
    panel.append(grid.el);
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
          placedOf(it.key) > 0 ? h('span', { class: 'shop-owned-placed' }, `盤上 ${placedOf(it.key)}`) : null,
        );
        b.classList.toggle('unusable', !usable(g.type, it.value));
        b.addEventListener('click', () => {
          select(it.key);
          goodsOpen = false;
          render();
          stepper.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
        return b;
      });
      owned.append(
        h('div', { class: 'shop-owned-row', 'data-type': g.type }, h('span', { class: 'shop-owned-type' }, CATALOG[g.type].label), h('span', { class: 'shop-owned-chips' }, ...chips)),
      );
    }
  }

  function renderTypes(): void {
    const save = store.getState().save;
    for (const x of typeTabs) {
      const open = typeOpen(save, x.t);
      x.btn.setAttribute('aria-selected', String(!goodsOpen && x.t === type));
      x.btn.classList.toggle('locked', !open);
      x.lock.hidden = open;
      x.btn.title = open ? '' : `面 ${displayNo(debutOf(x.t))} をクリアすると解放`;
    }
    goodsTab.setAttribute('aria-selected', String(goodsOpen));
  }

  function render(): void {
    renderTypes();
    renderPanel();
    grid?.update();
    renderOwned();
  }

  const screen = h(
    'div',
    { class: 'screen shop' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, 'ショップ'), coins.el),
    h(
      'div',
      { class: 'shop-body' },
      h('p', { class: 'shop-intro' }, '買った素子はすべての面で使えます。練習の面では、置ける数に上限があります。道具・飾りも買った値段で売り戻せます。'),
      typeNav,
      panel,
      h('section', { class: 'shop-owned' }, h('h2', { class: 'shop-owned-head' }, '手持ち'), owned),
      h('p', { class: 'shop-foot' }, '買った素子は同じ値段で売り戻せます。'),
    ),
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
    stepper.destroy();
    grid?.destroy();
    screen.remove();
  };
};
