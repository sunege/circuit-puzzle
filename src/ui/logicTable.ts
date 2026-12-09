// 論理の面(T113)の真理値表。グラフの下と結果シートが使う。
import type { LogicCell } from '../judge/judge';
import type { StageDef } from '../stages/types';
import { h } from './dom';
import type { MeasureStatus, Measurement } from './measure';

type LogicSpec = Extract<StageDef['judge'], { type: 'logic' }>;

/** logic の面なら judge の仕様、そうでなければ null。 */
export function logicSpecOf(stage: StageDef): LogicSpec | null {
  return stage.judge.type === 'logic' ? stage.judge : null;
}

/** 測った電圧のマスの文字: 「4.30 V ✓」(合わない ✗、決まらない ?)。 */
export function logicCellText(c: LogicCell): string {
  return `${c.v.toFixed(2)} V ${c.bit === null ? '?' : c.ok ? '✓' : '✗'}`;
}

/**
 * 真理値表の表を作る。cells が null なら期待の 0/1 だけ(測る前)、あれば測った電圧と ✓ / ✗ / ?。
 * dim は前回の測定(盤が変わったあと)のとき薄くする。
 */
export function buildLogicTable(stage: StageDef, cells: LogicCell[][] | null, dim = false): HTMLTableElement {
  const spec = logicSpecOf(stage);
  if (!spec) throw new Error('buildLogicTable: logic のステージではありません');
  const outs = stage.probes.map((p, k) => p.label || `OUT${k + 1}`);
  const head = h('tr', {}, ...spec.inputs.map((n) => h('th', { class: 'lt-in' }, n)), ...outs.map((n) => h('th', { class: 'lt-out' }, n)));
  const body = spec.rows.map((row, r) =>
    h(
      'tr',
      { 'data-row': String(r) },
      ...row.in.map((b) => h('td', { class: 'lt-in' }, String(b))),
      ...row.out.map((b, k) => {
        const c = cells?.[r]?.[k];
        if (!c) return h('td', { class: 'lt-out' }, String(b));
        const cls = c.bit === null ? 'lt-out undecided' : c.ok ? 'lt-out ok' : 'lt-out ng';
        return h('td', { class: cls, title: `期待 ${b}` }, logicCellText(c));
      }),
    ),
  );
  return h('table', { class: dim ? 'logic-table dim' : 'logic-table' }, h('thead', {}, head), h('tbody', {}, ...body));
}

export interface LogicPanel {
  el: HTMLElement;
  /** 測定の状態が変わったときに呼ぶ(測る前は期待だけ、測ったあとは電圧と ✓ / ✗)。 */
  update(m: Measurement | null, status: MeasureStatus): void;
}

/** グラフの下の真理値表(たためる)。logic の面でなければ null。 */
export function createLogicPanel(stage: StageDef): LogicPanel | null {
  if (!logicSpecOf(stage)) return null;
  const toggle = h('button', { class: 'logic-toggle', type: 'button', 'aria-expanded': 'true' }, '真理値表 ▾');
  const holder = h('div', { class: 'logic-body' });
  const el = h('div', { class: 'logic-panel' }, toggle, holder);
  let open = true;
  toggle.addEventListener('click', () => {
    open = !open;
    holder.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '真理値表 ▾' : '真理値表 ▸';
  });
  const update = (m: Measurement | null, status: MeasureStatus): void => {
    const cells = status === 'none' ? null : (m?.evaluation.judge?.logic ?? null);
    holder.replaceChildren(buildLogicTable(stage, cells, status === 'stale'));
  };
  update(null, 'none');
  return { el, update };
}
