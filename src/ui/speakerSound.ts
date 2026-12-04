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
