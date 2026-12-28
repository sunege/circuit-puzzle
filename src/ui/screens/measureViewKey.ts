// measureController が、描き直しが要るかを調べる文字列と、描き直しのまわりの小さな補助(measureController から分けた)。
import type { StageDef } from '../../stages/types';
import { labCoarseNote, labStageDt } from '../../stages/lab';
import type { BoardState } from '../../board/model';
import { switchMarks } from '../graph';
import type { LabGraphView } from '../labView';
import type { LabRefine } from './labRefine';

/** 描き直しの判定に使う、表示の状態(実験室・単元の面・パズルの電圧の拡大とカーソル)の文字列(T125・T126・T256)。 */
export const labViewKey = (v: LabGraphView | undefined): string => (v ? `${v.mode}${v.freqAxis}${v.vAxis}${v.fftSpan ?? ''}:${v.sweepInput}${v.sweepRange}${v.bodeAxis}${v.bodePhase}${v.xySquare ? `sq${v.xyHalf}` : ''}${v.bits ?? 'a'}${v.chAxis}${JSON.stringify(v.ch)}/${v.hidden.join('')}/${v.hiddenCurrents.join(',')}/${v.time ? `${v.time.center},${v.time.div}` : ''}/${v.volt ? `${v.volt.div},${v.volt.shift}` : ''}/${v.cursors.length}` : '');

/** 実験室のグラフの左下の注意(細かく計算した区間 > 粗い計算の注意。T124・T129)。fresh は測定が今の盤面と合っているか。 */
export function labGraphNote(stage: StageDef, board: BoardState, fresh: boolean, refine: LabRefine | undefined): string | undefined {
  const fine = fresh ? refine?.note() : null;
  if (fine) return fine;
  const coarse = labCoarseNote(stage.durationS, board, labStageDt(stage, board));
  if (!coarse) return undefined;
  return refine?.canRefine() ? `${coarse}。拡大中は 表示 → この区間を細かく計算` : coarse;
}

/** 凡例の項目に焦点があれば、描き直したあとに戻す(T133)。 */
export function keepLegendFocus<T>(svg: SVGSVGElement, draw: () => T): T {
  const active = document.activeElement;
  const probe = active instanceof Element && svg.contains(active) ? active.closest('.g-legend-item')?.getAttribute('data-probe') : null;
  const g = draw();
  if (probe != null) svg.querySelector<SVGElement>(`.g-legend-item[data-probe="${probe}"]`)?.focus();
  return g;
}

/** 縦の点線(時刻を決められる面で、スイッチの timing が変わったら描き直す)の文字列。 */
export const switchMarkKey = (stage: StageDef, board: BoardState): string =>
  switchMarks(stage, board)
    .map((m) => `${m.t}${m.label}`)
    .join(',');

export const reducedMotion = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
