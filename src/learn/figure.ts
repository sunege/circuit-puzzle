// 回路の図の盤(T146)と、図に重ねる数値(T147)。tweakBoard も同じ外し方・値の入れ方を使う。
import { withFixedParts } from '../board/fixed';
import { EMPTY_BOARD } from '../board/model';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { activeProbes, withStageFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import { nearestStepIndex } from '../judge/judge';
import { readProbe } from '../sim/probe';
import type { CircuitFigure, SpectrumFigure, WaveFigure } from './types';

/** 部品を外し(配線は残す)、値を入れる。 */
export function editParts(board: BoardState, remove: readonly string[] = [], set: Readonly<Record<string, number>> = {}): BoardState {
  return {
    ...board,
    parts: board.parts
      .filter((p) => !remove.includes(p.id))
      .map((p) => (set[p.id] !== undefined ? { ...p, value: set[p.id] } : p)),
  };
}

/** 固定の配線の id(箱の中も)。評価と描画で足し直されるので、計算からは外せない。 */
export function fixedWireIds(stage: StageDef): Set<string> {
  return new Set(withStageFixtures(stage, EMPTY_BOARD).wires.map((w) => w.id));
}

/** 図の盤(`show` の盤から `remove` と、`removeWires` の固定でない配線を外し、`set` を入れたもの)。計算にもこれを使う。 */
export function figureBoard(stage: StageDef, fig: CircuitFigure | WaveFigure | SpectrumFigure): BoardState {
  const base = fig.show === 'fixed' ? withStageFixtures(stage, EMPTY_BOARD) : withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
  const edited = editParts(base, fig.remove, fig.set);
  const cut = 'removeWires' in fig ? fig.removeWires : undefined;
  const fixed = cut ? fixedWireIds(stage) : undefined;
  const board = cut ? { ...edited, wires: edited.wires.filter((w) => !cut.includes(w.id) || fixed?.has(w.id)) } : edited;
  const hide = 'hideValue' in fig ? fig.hideValue : undefined;
  return hide ? { ...board, parts: board.parts.map((p) => (hide.includes(p.id) ? { ...p, label: '' } : p)) } : board;
}

/** 回路の図に描く盤。`figureBoard` に固定のものを足してから `removeWires` を外す(先に外すと足し直される)。 */
export function figureDrawBoard(stage: StageDef, fig: CircuitFigure): BoardState {
  const board = withStageFixtures(stage, figureBoard(stage, fig));
  const cut = fig.removeWires;
  return cut ? { ...board, wires: board.wires.filter((w) => !cut.includes(w.id)) } : board;
}

/** 数値(札・電流の札・電位の色・流れ)を重ねる図か。 */
export function figureNeedsEvaluation(fig: CircuitFigure): boolean {
  return Boolean(fig.readings || fig.currents || fig.potential || fig.flow);
}

const evalCache = new WeakMap<CircuitFigure, Evaluation>();

/** 図の盤(`figureBoard`)を `evaluateBoard` に通した結果。図ごとにメモ化する。 */
export function figureEvaluation(stage: StageDef, fig: CircuitFigure): Evaluation {
  let ev = evalCache.get(fig);
  if (!ev) {
    ev = evaluateBoard(stage, figureBoard(stage, fig));
    evalCache.set(fig, ev);
  }
  return ev;
}

function three(x: number): string {
  return x.toPrecision(3);
}

export function currentText(amps: number): string {
  if (Math.abs(amps) < 1e-6) return '0 mA';
  if (Math.abs(amps) >= 1) return `${three(amps)} A`;
  return `${three(amps * 1000)} mA`;
}

export function voltageText(volts: number): string {
  return Math.abs(volts) < 1e-3 ? '0 V' : `${three(volts)} V`;
}

/** 札の付け先: 部品(電流計の id)か、印(OUT など)。 */
export type ReadingAnchor = { part: string } | { marker: string };

export interface FigureReading {
  /** 測定点の名前(「電流」「真ん中」) */
  label: string;
  /** 値(「9.00 mA」「6.00 V」)。札は `${label} ${text}` */
  text: string;
  anchor: ReadingAnchor;
}

/** 面の probes の、`atS` に最も近いステップ(なければ最後)の値。電流は `fixedPartId` の部品、電圧は `marker` の印に付ける。sim がなければ空。 */
export function figureReadings(stage: StageDef, board: BoardState, evaluation: Evaluation, atS?: number): FigureReading[] {
  const sim = evaluation.sim;
  if (!sim) return [];
  const defs = activeProbes(stage, withStageFixtures(stage, board));
  return evaluation.probes.map((p, i) => {
    const series = readProbe(sim, p);
    const last = (atS === undefined ? series[series.length - 1] : series[nearestStepIndex(sim.times, atS)]) ?? 0;
    const def = defs[i];
    const anchor: ReadingAnchor = def?.kind === 'current' ? { part: def.fixedPartId } : { marker: def?.kind === 'voltage' ? def.marker : '' };
    return { label: evaluation.probeLabels[i] ?? def?.label ?? '', text: p.kind === 'current' ? currentText(last) : voltageText(last), anchor };
  });
}
