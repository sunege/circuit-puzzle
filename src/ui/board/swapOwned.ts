// 交換のポップアップの最初の段(T81): 手持ちの値のチップだけを折り返して並べ、下に「ショップ(ほかの値)」。
// まとまりのある部品(T120)は、種類のチップ 1 段だけ(ショップの段はない)。
import type { ItemKey } from '../../board/items';
import { formatValue, parseItemKey } from '../../board/items';
import { CATALOG, FAMILY_MEMBER_LABELS } from '../../board/catalog';
import type { PartType } from '../../board/model';
import { h } from '../dom';
import { ownedDecadeGroups } from '../swapModel';
import type { ValueGridChipInfo } from '../valueGrid';

export interface SwapOwnedOptions {
  type: PartType;
  keys: readonly ItemKey[];
  chipInfo(key: ItemKey): ValueGridChipInfo;
  onPick(key: ItemKey): void;
  /** なければ「ショップ(ほかの値)」のボタンを出さない(単元の面。T176)。 */
  onShop?(): void;
}

function swapChip(key: ItemKey, label: string, info: ValueGridChipInfo, onPick: (key: ItemKey) => void): HTMLButtonElement {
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
  btn.addEventListener('click', () => onPick(key));
  return btn;
}

export function createSwapOwned(o: SwapOwnedOptions): HTMLElement {
  const makeChip = (key: ItemKey): HTMLButtonElement => {
    const item = parseItemKey(key);
    const label = item?.value === undefined ? CATALOG[o.type].label : formatValue(o.type, item.value);
    return swapChip(key, label, o.chipInfo(key), o.onPick);
  };
  // 桁のタブ(T207): 持っている値のある桁が 2 つ以上のときだけ。最初は今の値の桁。
  const groups = ownedDecadeGroups(o.type, o.keys);
  const chipsEl = h('div', { class: 'vg-chips swap-owned-chips' });
  let tabRow: HTMLElement | null = null;
  if (groups.length >= 2) {
    let active = Math.max(0, groups.findIndex((g) => g.keys.some((k) => o.chipInfo(k).current === true)));
    const row = h('div', { class: 'vg-decades swap-owned-decades', role: 'tablist', 'aria-label': '桁' });
    const btns = groups.map((g, i) => {
      const b = h('button', { class: 'vg-decade', type: 'button', role: 'tab' }, g.label);
      b.addEventListener('click', () => {
        active = i;
        render();
      });
      row.append(b);
      return b;
    });
    const render = (): void => {
      btns.forEach((b, i) => {
        b.classList.toggle('active', i === active);
        b.setAttribute('aria-selected', String(i === active));
      });
      chipsEl.replaceChildren(...groups[active].keys.map(makeChip));
    };
    render();
    tabRow = row;
  } else {
    chipsEl.append(...o.keys.map(makeChip));
  }
  const onShop = o.onShop;
  let shop: HTMLButtonElement | null = null;
  if (onShop) {
    shop = h('button', { class: 'swap-to-shop', type: 'button' }, '🛒 ショップ(ほかの値)');
    shop.addEventListener('click', onShop);
  }
  return h(
    'div',
    { class: 'swap-owned' },
    tabRow,
    chipsEl,
    onShop && o.keys.length <= 1 && o.keys[0] !== undefined && o.chipInfo(o.keys[0]).current ? h('p', { class: 'swap-owned-none' }, 'ほかの値は持っていません') : null,
    shop,
  );
}

export interface SwapFamilyOptions {
  /** 並べる仲間の種類(`familySwapTypes`)。値のない種類なので品物のキー = 種類。 */
  types: readonly PartType[];
  chipInfo(key: ItemKey): ValueGridChipInfo;
  onPick(key: ItemKey): void;
}

/** まとまりの部品の種類のチップ(T120): 「NPN」「PNP」「FET(N)」「FET(P)」と、その下に「いま」「×N」「50 コイン」など。 */
export function createSwapFamily(o: SwapFamilyOptions): HTMLElement {
  const chips = o.types.map((type) => {
    const info = o.chipInfo(type);
    return swapChip(type, FAMILY_MEMBER_LABELS[type] ?? CATALOG[type].label, { ...info, title: info.title?.replace('値', '種類') }, o.onPick);
  });
  return h('div', { class: 'swap-owned swap-family' }, h('div', { class: 'vg-chips swap-owned-chips' }, ...chips));
}
