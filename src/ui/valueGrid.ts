// 値の格子(T37): 桁のタブ + 値のチップ。選んだチップの行のすぐ下に、呼び出し側の要素を差し込める。
// 交換のポップアップ(T39)・トレイの「＋ 在庫」(T40)で共通に使う。
import { CATALOG } from '../board/catalog';
import { formatValue, hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import type { PartType } from '../board/model';
import { h } from './dom';
import { decadeIndexOf, decadeTabs } from './shopModel';
import { countColumns, detailInsertIndex } from './valueGridModel';

/** チップの中身。呼び出し側が品物ごとに決める。 */
export interface ValueGridChipInfo {
  /** 値の下の小さな文字(「×2」「5 コイン」など)。 */
  sub: string;
  /** 薄くする(押せる)。 */
  dim?: boolean;
  /** 押せなくする。 */
  disabled?: boolean;
  /** 今の値(交換で、盤上の部品の値)。枠を点線にする。 */
  current?: boolean;
  /** sub を強調する(手持ちがあるときなど)。 */
  emphasis?: boolean;
  /** ツールチップ。 */
  title?: string;
  /** 手持ちの ON/OFF のトグル(在庫の格子)。あればマスの下段にスイッチと「ON」「OFF」を出し、`aria-pressed` はこの値になる。 */
  on?: boolean;
}

export interface ValueGridOptions {
  type: PartType;
  /** 実験室の値の候補(コンデンサは 1 nF〜。T92)。 */
  lab?: boolean;
  /** 最初に選んでおく品物(なければ null)。その桁のタブを開く。 */
  selected?: ItemKey | null;
  chipInfo(key: ItemKey): ValueGridChipInfo;
  /** チップを押した。選ぶかどうかは呼び出し側が決める(select を呼ぶ)。 */
  onPick(key: ItemKey): void;
  /** 選んだチップの行の下に差し込む要素。null なら差し込まない。同じ要素を返し続けてよい(作り直さない)。 */
  detail?(key: ItemKey): HTMLElement | null;
}

export interface ValueGrid {
  el: HTMLElement;
  /** チップの中身と差し込みの行を描き直す(チップと差し込みの要素は作り直さない)。 */
  update(): void;
  /** 品物を選ぶ。違う桁ならそのタブを開く。null で選択を外す。 */
  select(key: ItemKey | null): void;
  destroy(): void;
}

interface Chip {
  key: ItemKey;
  btn: HTMLButtonElement;
  sub: HTMLSpanElement;
  /** トグルの下段(スイッチの絵と ON/OFF の文字)。トグルのマスだけ使う。 */
  toggleText: HTMLSpanElement;
  /** 今の値の札「いま」(トグルのマスだけ)。 */
  now: HTMLSpanElement;
}

export function createValueGrid(opts: ValueGridOptions): ValueGrid {
  const { type } = opts;
  const tabs = decadeTabs(type, opts.lab);
  let selected: ItemKey | null = opts.selected ?? null;
  const initialValue = (selected !== null ? parseItemKey(selected)?.value : undefined) ?? CATALOG[type].defaultValue;
  let decade = initialValue === undefined ? 0 : Math.min(decadeIndexOf(type, initialValue, opts.lab), Math.max(0, tabs.length - 1));

  const decadeRow = h('div', { class: 'vg-decades', role: 'tablist', 'aria-label': '桁' });
  const decadeBtns = tabs.map((tab, i) => {
    const b = h('button', { class: 'vg-decade', type: 'button', role: 'tab' }, tab.label);
    b.addEventListener('click', () => {
      if (decade === i) return;
      decade = i;
      renderChips();
    });
    decadeRow.append(b);
    return b;
  });
  const chipsEl = h('div', { class: 'vg-chips' });
  const detailWrap = h('div', { class: 'vg-detail' });
  const el = h('div', { class: 'vg' }, tabs.length > 1 ? decadeRow : null, chipsEl);

  let chips: Chip[] = [];

  /** 今の桁のチップを作り直す(桁を変えたときだけ)。 */
  function renderChips(): void {
    decadeBtns.forEach((b, i) => b.setAttribute('aria-selected', String(i === decade)));
    const keys: ItemKey[] = hasItemValue(type) ? (tabs[decade]?.values ?? []).map((v) => itemKey(type, v)) : [type];
    chips = keys.map((key) => {
      const item = parseItemKey(key);
      const label = item?.value === undefined ? CATALOG[type].label : formatValue(type, item.value);
      const sub = h('span', { class: 'vg-chip-sub' });
      const toggleText = h('span', { class: 'vg-toggle-text' });
      const now = h('span', { class: 'vg-chip-now', hidden: '' }, 'いま');
      const btn = h('button', { class: 'vg-chip', type: 'button', 'data-key': key }, now, h('span', { class: 'vg-chip-value' }, label), sub, h('span', { class: 'vg-toggle', 'aria-hidden': 'true' }, h('span', { class: 'vg-switch' }), toggleText));
      btn.addEventListener('click', () => opts.onPick(key));
      return { key, btn, sub, toggleText, now };
    });
    detailWrap.remove();
    chipsEl.replaceChildren(...chips.map((c) => c.btn));
    update();
  }

  function update(): void {
    for (const c of chips) {
      const info = opts.chipInfo(c.key);
      c.sub.textContent = info.sub;
      const toggle = info.on !== undefined;
      c.btn.classList.toggle('toggle', toggle);
      c.btn.classList.toggle('on', info.on === true);
      c.toggleText.textContent = info.on === true ? 'ON' : 'OFF';
      c.now.hidden = !(toggle && info.current === true);
      c.btn.setAttribute('aria-pressed', String(toggle ? info.on === true : c.key === selected));
      c.btn.classList.toggle('dim', info.dim === true);
      c.btn.classList.toggle('current', info.current === true);
      c.btn.classList.toggle('emphasis', info.emphasis === true);
      c.btn.disabled = info.disabled === true;
      if (info.title) c.btn.title = info.title;
      else c.btn.removeAttribute('title');
    }
    placeDetail();
  }

  /** 列数。差し込みの行を一時的に隠して、チップの上端の位置から数える(要素は動かさない)。 */
  function measureColumns(): number {
    const shown = detailWrap.isConnected;
    if (shown) detailWrap.style.display = 'none';
    const cols = countColumns(chips.map((c) => c.btn.offsetTop));
    if (shown) detailWrap.style.display = '';
    return cols;
  }

  /** 差し込みの行を、選んだチップの行の直後に置く。すでにそこにあれば動かさない(長押し中のボタンを保つ)。 */
  function placeDetail(): void {
    const index = chips.findIndex((c) => c.key === selected);
    const content = index >= 0 && selected !== null && opts.detail ? opts.detail(selected) : null;
    if (!content) {
      detailWrap.remove();
      return;
    }
    if (content.parentElement !== detailWrap) detailWrap.replaceChildren(content);
    const at = detailInsertIndex(index, measureColumns(), chips.length);
    const before = chips[at - 1]?.btn ?? null;
    if (detailWrap.isConnected && detailWrap.previousElementSibling === before) return;
    if (before) before.after(detailWrap);
    else chipsEl.prepend(detailWrap);
  }

  function select(key: ItemKey | null): void {
    selected = key;
    const item = key !== null ? parseItemKey(key) : null;
    if (item && item.type === type && item.value !== undefined) {
      const d = decadeIndexOf(type, item.value);
      if (d !== decade) {
        decade = d;
        renderChips();
        return;
      }
    }
    update();
  }

  // 画面の幅が変わると列数が変わるので、差し込みの位置を直す(高さの変化では直さない)。
  let lastWidth = -1;
  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          const w = chipsEl.clientWidth;
          if (w === lastWidth) return;
          lastWidth = w;
          placeDetail();
        });
  observer?.observe(chipsEl);

  renderChips();

  return {
    el,
    update,
    select,
    destroy() {
      observer?.disconnect();
      el.remove();
    },
  };
}
