// 交換のポップアップのチップの段(T81): 値のチップを折り返して並べ(★ のタブ・単元の面)、下に「★ を編集」。
// まとまりのある部品(T120)は、種類のチップ 1 段だけ。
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
  /** 出さなければ「★ を編集」を出さない。押すと在庫の全部の値の ★ のトグルの格子に切り替える。 */
  onTidy?(): void;
  /** チップの下に出す案内(★ がまだないとき)。 */
  note?: string;
  /** true なら桁のタブに分けず、全部を 1 段に並べる(部品セットの面。T258)。 */
  flat?: boolean;
  /** 桁のタブを実験室の区切り(コンデンサは 1 nF〜)にする。 */
  lab?: boolean;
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
  const groups = o.flat === true ? [] : ownedDecadeGroups(o.type, o.keys, o.lab);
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
  const actions = h('div', { class: 'swap-actions' });
  if (o.onTidy) {
    const tidy = h('button', { class: 'swap-to-stock swap-tidy', type: 'button' }, '★ を編集');
    tidy.addEventListener('click', o.onTidy);
    actions.append(tidy);
  }
  return h(
    'div',
    { class: 'swap-owned' },
    tabRow,
    chipsEl,
    o.note ? h('p', { class: 'swap-owned-none' }, o.note) : null,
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
