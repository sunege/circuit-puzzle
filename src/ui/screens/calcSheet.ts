// 道具「回路の電卓」のシート(T187)。5 つのタブ・入力(数 + 接頭辞)・答え・式。入力を変えるたびに出し直す。
import { CALC_TABS, UNIT_SCALES, calcResult } from '../calcModel';
import type { CalcTab, CalcTabId } from '../calcModel';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';

/** 最後に開いたタブと入力。play 画面のあいだだけ覚える(セーブしない)。 */
export interface CalcMemory {
  tab: CalcTabId;
  inputs: Partial<Record<CalcTabId, Record<string, { num: string; scale: number }>>>;
}

export function createCalcMemory(): CalcMemory {
  return { tab: 'divider', inputs: {} };
}

function inputsOf(memory: CalcMemory, tab: CalcTab): Record<string, { num: string; scale: number }> {
  let inputs = memory.inputs[tab.id];
  if (!inputs) {
    inputs = Object.fromEntries(tab.fields.map((f) => [f.key, { num: f.num, scale: f.scale }]));
    memory.inputs[tab.id] = inputs;
  }
  return inputs;
}

/** タブの中身(入力・答え・式)。 */
function tabPanel(tab: CalcTab, memory: CalcMemory): HTMLElement {
  const inputs = inputsOf(memory, tab);
  const result = h('div', { class: 'calc-result', 'aria-live': 'polite' });
  const update = (): void => {
    const rows = calcResult(tab, inputs);
    result.replaceChildren(
      ...(typeof rows === 'string'
        ? [h('p', { class: 'calc-error' }, rows)]
        : rows.map((r) => h('div', { class: 'calc-row' }, h('span', { class: 'calc-row-label' }, r.label), h('span', { class: 'calc-row-value' }, r.value)))),
    );
  };

  const fields = tab.fields.map((f) => {
    const state = inputs[f.key];
    const id = `calc-${tab.id}-${f.key}`;
    const num = h('input', { id, class: 'calc-num', type: 'text', inputmode: 'decimal', autocomplete: 'off', value: state.num });
    num.addEventListener('input', () => {
      state.num = num.value;
      update();
    });
    const options = UNIT_SCALES[f.unit];
    let unit: HTMLElement;
    if (options.length === 1) {
      unit = h('span', { class: 'calc-unit' }, options[0].label);
    } else {
      const select = h('select', { class: 'calc-unit', 'aria-label': `${f.label} の単位` }, ...options.map((o) => h('option', { value: String(o.scale) }, o.label)));
      select.value = String(state.scale);
      select.addEventListener('change', () => {
        state.scale = Number(select.value);
        update();
      });
      unit = select;
    }
    return h('div', { class: 'calc-field' }, h('label', { class: 'calc-label', for: id }, f.label), num, unit);
  });

  update();
  return h('div', { class: 'calc-panel', role: 'tabpanel' }, h('div', { class: 'calc-fields' }, ...fields), result, h('p', { class: 'calc-formula' }, tab.formula));
}

/** 電卓のシートを開く。 */
export function openCalc(host: HTMLElement, memory: CalcMemory): Sheet {
  const holder = h('div', { class: 'calc-holder' });
  const tabButtons = CALC_TABS.map((tab) => {
    const b = h('button', { class: 'calc-tab', type: 'button', role: 'tab' }, tab.title);
    b.addEventListener('click', () => show(tab.id));
    return b;
  });
  const show = (id: CalcTabId): void => {
    memory.tab = id;
    const tab = CALC_TABS.find((t) => t.id === id) ?? CALC_TABS[0];
    CALC_TABS.forEach((t, i) => {
      tabButtons[i].classList.toggle('active', t.id === tab.id);
      tabButtons[i].setAttribute('aria-selected', String(t.id === tab.id));
    });
    holder.replaceChildren(tabPanel(tab, memory));
  };
  show(memory.tab);
  const body = h('div', { class: 'calc-body' }, h('div', { class: 'calc-tabs', role: 'tablist', 'aria-label': '計算の種類' }, ...tabButtons), holder);
  return openSheet(host, { title: '回路の電卓', className: 'calc', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
}
