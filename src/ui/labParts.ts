import { readProbe } from '../sim/probe';
import type { HeadPart, Measurement } from './measure';
import type { StageDef } from '../stages/types';

const num = (v: number): string => String(Number(v.toFixed(2)));

/** 実験室(T72)の見出し行: 測定点ごとに「OUT1 −5〜5 V」(測定中の全点の最小〜最大)。ショートは「ショート」。 */
export function labHeadParts(stage: StageDef, m: Measurement): HeadPart[] {
  const sim = m.evaluation.sim;
  if (!sim) return [];
  if (m.evaluation.judge?.short) return [{ text: 'ショート', ok: false }];
  return m.evaluation.probes.flatMap((p, k): HeadPart[] => {
    if (p.kind !== 'voltage') return []; // 電流は見出し行に出さない(T183)
    const series = readProbe(sim, p);
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of series) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const label = m.evaluation.probeLabels[k] ?? stage.probes[k]?.label ?? `OUT${k + 1}`;
    const range = Number.isFinite(lo) ? `${num(lo)}〜${num(hi)}` : '—';
    return [{ text: `${label} ${range} V`, short: `${label} ${range}`, ok: null }];
  });
}
