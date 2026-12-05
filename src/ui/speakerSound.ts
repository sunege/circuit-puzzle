import { terminalPositions } from '../board/shape';
import type { BoardState } from '../board/model';
import type { Evaluation } from '../stages/evaluate';
import { pointKey } from './tester';

/** 盤の最初のスピーカーの 2 つの端子の電圧の差(時刻ごと)。スピーカー・測定がない、端子が節点に載っていないときは null(T208)。 */
export function speakerSeries(board: BoardState, evaluation: Evaluation | null): { times: Float64Array; values: Float64Array } | null {
  const sim = evaluation?.sim;
  if (!sim || !evaluation?.pointNodes) return null;
  const speaker = board.parts.find((p) => p.type === 'speaker');
  if (!speaker) return null;
  const nodes = terminalPositions(speaker).map((t) => evaluation.pointNodes?.[pointKey(t)]);
  const [a, b] = nodes;
  if (a === undefined || b === undefined) return null;
  const va = sim.voltages[a];
  const vb = sim.voltages[b];
  if (!va || !vb || va.length === 0) return null;
  const n = Math.min(va.length, vb.length, sim.times.length);
  const values = new Float64Array(n);
  for (let i = 0; i < n; i++) values[i] = (va[i] as number) - (vb[i] as number);
  return { times: sim.times.slice(0, n), values };
}

/** 測定点 OUT1 の電圧(GND に対して。時刻ごと)。OUT1 がない・電圧でない・測定がないときは null(T243)。 */
export function out1Series(evaluation: Evaluation | null): { times: Float64Array; values: Float64Array } | null {
  const sim = evaluation?.sim;
  if (!sim || !evaluation) return null;
  const i = evaluation.probeLabels.indexOf('OUT1');
  const probe = i >= 0 ? evaluation.probes[i] : undefined;
  if (probe?.kind !== 'voltage') return null;
  const v = sim.voltages[probe.node];
  if (!v || v.length === 0) return null;
  const n = Math.min(v.length, sim.times.length);
  return { times: sim.times.slice(0, n), values: Float64Array.from(v.subarray(0, n)) };
}

/** 実験室の 🔊 が鳴らす値。盤のスピーカーが先。なければ outFallback(音の面の回路例)のとき OUT1 の電圧。`source` は鳴らすもの。 */
export function labSoundSeries(
  board: BoardState,
  evaluation: Evaluation | null,
  outFallback: boolean,
): { times: Float64Array; values: Float64Array; source: 'speaker' | 'out1' } | null {
  const sp = speakerSeries(board, evaluation);
  if (sp) return { ...sp, source: 'speaker' };
  if (!outFallback) return null;
  const out = out1Series(evaluation);
  return out ? { ...out, source: 'out1' } : null;
}
