// 実験室のグラフの見出し行の CSV 保存のボタン(T95)。最後の測定があるときだけ出る。
import { readProbe } from '../../sim/probe';
import { h } from '../dom';
import { setGraphIcon } from '../graphIcons';
import { downloadText, safeFileName } from '../download';
import type { Measurement } from '../measure';
import { waveCsv } from '../waveCsv';

export function createCsvButton(getMeasurement: () => Measurement | null, getName: () => string): { el: HTMLButtonElement; sync(): void } {
  const el = h('button', { class: 'btn graph-icon-btn graph-csv', type: 'button', 'data-action': 'lab-csv', title: '最後の測定の波形を CSV で保存', 'aria-label': '最後の測定の波形を CSV で保存', hidden: '' });
  setGraphIcon(el, 'csv');
  const sync = (): void => {
    el.hidden = !getMeasurement()?.evaluation.sim;
  };
  el.addEventListener('click', () => {
    const ev = getMeasurement()?.evaluation;
    if (!ev?.sim) return;
    const sim = ev.sim;
    const series = ev.probes.map((p, i) => ({ label: ev.probeLabels[i] ?? `OUT${i + 1}`, unit: p.kind === 'current' ? 'A' : 'V', values: readProbe(sim, p) }));
    downloadText(`${safeFileName(getName())}-wave.csv`, waveCsv(sim.times, series), 'text/csv');
  });
  return { el, sync };
}
