// 交換のポップアップの最初の段(T81): 手持ちの値のチップだけを折り返して並べ、下に「在庫から選ぶ」。
// まとまりのある部品(T120)は、種類のチップ 1 段だけ(在庫の段はない)。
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
  /** なければ「在庫から選ぶ」のボタンを出さない(単元の面。T176)。 */
  onStock?(): void;
  /** 「手持ちを整える」の状態。true なら「しまう」の札を出し、押すと onStow。 */
  tidy?: boolean;
  /** 出さなければ「手持ちを整える」を出さない。on で整える状態に入る・出る。 */
  onTidy?(on: boolean): void;
  /** 整える状態のチップの中身(今の値は札なし)。 */
  tidyChipInfo?(key: ItemKey): ValueGridChipInfo;
  /** 整える状態でチップを押した(しまえる値だけ呼ぶ)。 */
  onStow?(key: ItemKey): void;
  /** その値をしまえるか。 */
  canStow?(key: ItemKey): boolean;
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
    if (o.tidy === true) {
      const stowable = o.canStow?.(key) === true;
      return swapChip(key, label, (o.tidyChipInfo ?? o.chipInfo)(key), () => {
        if (stowable) o.onStow?.(key);
      });
    }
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
  const onStock = o.onStock;
  const actions = h('div', { class: 'swap-actions' });
  if (o.tidy === true) {
    const done = h('button', { class: 'swap-to-stock swap-tidy', type: 'button' }, '完了');
    done.addEventListener('click', () => o.onTidy?.(false));
    actions.append(done);
  } else {
    if (onStock) {
      const stock = h('button', { class: 'swap-to-stock', type: 'button' }, '在庫から選ぶ');
      stock.addEventListener('click', onStock);
      actions.append(stock);
    }
    if (o.onTidy && o.keys.length > 1) {
      const tidy = h('button', { class: 'swap-to-stock swap-tidy', type: 'button' }, '手持ちを整える');
      tidy.addEventListener('click', () => o.onTidy?.(true));
      actions.append(tidy);
    }
  }
  return h(
    'div',
    { class: 'swap-owned' },
    tabRow,
    chipsEl,
    onStock && o.tidy !== true && o.keys.length <= 1 && o.keys[0] !== undefined && o.chipInfo(o.keys[0]).current ? h('p', { class: 'swap-owned-none' }, 'ほかの値は手持ちにありません') : null,
    actions.childElementCount > 0 ? actions : null,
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
