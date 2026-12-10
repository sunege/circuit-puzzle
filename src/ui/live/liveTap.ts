// その場で鳴らす音の取り出し口(T284): 盤のスピーカーの 2 端子の節点、なければ測定点 1(OUT1)。
import type { BoardState } from '../../board/model';
import { terminalPositions } from '../../board/model';
import type { Evaluation } from '../../stages/evaluate';
import { AMP_FULL_SCALE_V } from '../screens/ampSoundButtons';
import { pointKey } from '../tester';
import { LIVE_PROBE_FULL_SCALE_V } from './liveEngine';
import type { LiveTap } from './liveEngine';

/** 音にする節点を求めるのに使う評価の一部(boardToNetlist の結果 + 測定点の名前でも作れる) */
export type LiveTapSource = Pick<Evaluation, 'pointNodes' | 'probes' | 'probeLabels'>;

/**
 * 盤の最初のスピーカーの 2 端子(物差し AMP_FULL_SCALE_V = 2.5 V)。なければ測定点 1 の電圧(物差し 5 V)。
 * どちらもなければ null。スピーカーの端子が節点に載っていないときも、測定点 1 へ進む。
 */
export function liveTap(board: BoardState, source: LiveTapSource): LiveTap | null {
  const speaker = board.parts.find((p) => p.type === 'speaker');
  if (speaker && source.pointNodes) {
    const [a, b] = terminalPositions(speaker).map((t) => source.pointNodes?.[pointKey(t)]);
    if (a !== undefined && b !== undefined) return { a, b, fullScaleV: AMP_FULL_SCALE_V };
  }
  const i = source.probeLabels.indexOf('OUT1');
  const probe = i >= 0 ? source.probes[i] : undefined;
  if (probe?.kind === 'voltage') return { a: probe.node, b: 0, fullScaleV: LIVE_PROBE_FULL_SCALE_V };
  return null;
}
