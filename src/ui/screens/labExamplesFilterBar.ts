// 回路例の画面の「探す欄」と絞るチップ(T244)。欄そのものは作り直さない(打っている途中で描き直してもフォーカスが残る)。
import { CATALOG } from '../../board/catalog';
import type { PartType } from '../../board/model';
import { NO_QUERY } from '../../game/labExamplesFilter';
import type { ExampleQuery } from '../../game/labExamplesFilter';
import { h } from '../dom';
import { symbolIcon } from '../tray';

export interface FilterBar {
  el: HTMLElement;
  query(): ExampleQuery;
}

/** `types` は回路例に出てくる部品の種類。変わるたびに `onChange`(一覧を描き直す側)が呼ばれる。 */
export function createFilterBar(types: readonly PartType[], onChange: () => void): FilterBar {
  let query: ExampleQuery = NO_QUERY;
  const input = h('input', { class: 'lab-ex-search', type: 'search', placeholder: '名前・ステージの番号で探す', 'aria-label': '回路例を探す', autocomplete: 'off' });
  const clear = h('button', { class: 'btn lab-ex-clear', type: 'button', 'data-action': 'lab-ex-clear' }, '絞り込みを消す');
  clear.hidden = true;
  const chip = (label: Node | string, name: string, isOn: () => boolean, toggle: () => void): HTMLButtonElement => {
    const b = h('button', { class: 'lab-chip lab-ex-chip', type: 'button', 'data-chip': name, 'aria-pressed': 'false' }, label);
    b.addEventListener('click', () => {
      toggle();
      sync();
      onChange();
    });
    chipOn.push(() => b.setAttribute('aria-pressed', String(isOn())));
    return b;
  };
  const chipOn: Array<() => void> = [];
  const partChips = types.map((t) =>
    chip(h('span', { class: 'lab-ex-chip-body' }, symbolIcon(t), CATALOG[t].label), `part:${t}`, () => query.parts.includes(t), () => {
      query = { ...query, parts: query.parts.includes(t) ? query.parts.filter((p) => p !== t) : [...query.parts, t] };
    }),
  );
  const soundChip = chip('♪ 音', 'sound', () => query.sound, () => {
    query = { ...query, sound: !query.sound };
  });
  const toggle = h('button', { class: 'lab-chip lab-ex-chip lab-ex-parts-toggle', type: 'button', 'aria-expanded': 'false', 'data-action': 'lab-ex-parts-toggle' });
  const partsRow = h('div', { class: 'lab-ex-chips lab-ex-parts-row' }, ...partChips);
  partsRow.hidden = true;
  toggle.addEventListener('click', () => {
    partsRow.hidden = !partsRow.hidden;
    sync();
  });
  const sync = (): void => {
    for (const f of chipOn) f();
    toggle.setAttribute('aria-expanded', String(!partsRow.hidden));
    toggle.textContent = `部品で絞る${query.parts.length > 0 ? `(${query.parts.length})` : ''} ${partsRow.hidden ? '▾' : '▴'}`;
    clear.hidden = query.text.trim() === '' && query.parts.length === 0 && !query.sound;
  };
  input.addEventListener('input', () => {
    query = { ...query, text: input.value };
    sync();
    onChange();
  });
  clear.addEventListener('click', () => {
    query = NO_QUERY;
    input.value = '';
    sync();
    onChange();
  });
  const el = h('div', { class: 'lab-ex-filter' }, input, h('div', { class: 'lab-ex-chips' }, soundChip, toggle, clear), partsRow);
  sync();
  return { el, query: () => query };
}
