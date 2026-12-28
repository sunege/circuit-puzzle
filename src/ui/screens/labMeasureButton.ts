// 実験室のグラフの「測定」ボタンとポップアップ(T128)。見えている区間・見えている測定点とオシロの CH(T385)の自動測定の表。
import { readProbe } from '../../sim/probe';
import { formatStats, measureWave } from '../autoMeasure';
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import { scopeLabel } from '../graphScope';
import type { ScopeLine } from '../graphScope';
import { isHidden, timeWindow } from '../labView';
import type { Measurement } from '../measure';
import { openPopover } from '../popover';
import type { Popover } from '../popover';
import { scopeValues } from '../scopeModel';
import type { LabViewControlsOptions } from './labViewControls';

export interface LabMeasureButton {
  el: HTMLButtonElement;
  /** 測定し直した・表示の状態が変わった(開いていれば表を作り直す)。 */
  sync(): void;
  destroy(): void;
}

export function createLabMeasureButton(getMeasurement: () => Measurement | null, o: LabViewControlsOptions, scopeLines: () => readonly ScopeLine[]): LabMeasureButton {
  const el = h('button', { class: 'btn graph-icon-btn graph-measure-btn', type: 'button', 'data-action': 'lab-measure', 'aria-expanded': 'false', 'aria-haspopup': 'dialog', 'aria-label': '自動測定', title: '自動測定' });
  setGraphIcon(el, 'measure');
  const body = h('div', { class: 'lab-measure-body' });
  let pop: Popover | null = null;

  const render = (): void => {
    // 周波数特性の間は使えない(T133)
    const bode = o.mode() === 'bode';
    el.disabled = bode;
    if (bode) {
      pop?.close();
    }
    el.title = bode ? '自動測定は波形・XY・FFT のときに使えます' : '自動測定';
    el.setAttribute('aria-expanded', String(pop !== null));
    if (!pop) return;
    const ev = getMeasurement()?.evaluation;
    const sim = ev?.sim;
    const view = o.scope.get();
    const win = timeWindow(view, o.durationS);
    const cols: { label: string; unit: 'V' | 'A'; stats: ReturnType<typeof measureWave> }[] = [];
    if (ev && sim) {
      ev.probes.forEach((p, i) => {
        if (isHidden(view, i)) return;
        cols.push({ label: ev.probeLabels[i] ?? `OUT${i + 1}`, unit: p.kind === 'current' ? 'A' : 'V', stats: measureWave(sim.times, readProbe(sim, p), win.t0, win.t1) });
      });
    }
    // オシロの CH は、グラフの線と同じ評価から(出力の前でも測れる)
    for (const l of scopeLines()) {
      const v = l.hidden ? null : scopeValues(l.evaluation, l.point);
      const times = l.evaluation.sim?.times;
      if (v && times) cols.push({ label: scopeLabel(l.ch, true), unit: 'V', stats: measureWave(times, v, win.t0, win.t1) });
    }
    body.replaceChildren();
    if (cols.length === 0) {
      body.append(h('p', { class: 'lab-measure-empty' }, '出力を押すと測ります'));
    } else {
      const tables = cols.map((c) => (c.stats ? formatStats(c.stats, c.unit) : null));
      const rows = ['最大', '最小', 'p-p', '平均', '実効値', '周波数'];
      body.append(
        h(
          'table',
          { class: 'lab-measure-table' },
          h('thead', {}, h('tr', {}, h('th', {}), ...cols.map((c) => h('th', { scope: 'col' }, c.label)))),
          h('tbody', {}, ...rows.map((name, r) => h('tr', {}, h('th', { scope: 'row' }, name), ...tables.map((t) => h('td', {}, t ? t[r].value : '—'))))),
        ),
      );
    }
    pop.reposition();
  };

  el.addEventListener('click', () => {
    if (pop) {
      pop.close();
      return;
    }
    pop = openPopover(o.host(), () => o.anchor().getBoundingClientRect(), body, {
      title: '自動測定(見えている区間)',
      className: 'lab-measure-pop',
      width: 340,
      ignoreOutside: (t) => el.contains(t) || o.keepOpen(t),
      onClose: () => {
        pop = null;
        render();
      },
    });
    render();
  });

  return { el, sync: render, destroy: () => pop?.close() };
}
