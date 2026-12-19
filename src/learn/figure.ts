// 回路の図の盤(T146)と、図に重ねる数値(T147)。tweakBoard も同じ外し方・値の入れ方を使う。
import { withFixedParts } from '../board/fixed';
import { EMPTY_BOARD } from '../board/model';
import { terminalPositions } from '../board/model';
import type { BoardState, GridPoint, Marker, PlacedPart, Wire } from '../board/model';
import { isBoxId } from '../board/blackBox';
import { floatingEnds, junctionPoints, openTerminals, pointInfo, wireGridPoints } from '../board/layout';
import { partLeadDirections } from '../board/partLeads';
import { switchStateAt } from '../board/switchState';
import type { SwitchState } from '../board/switchState';
import type { SegmentFlow } from '../board/wireFlow';
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { activeProbes, netlistContextOf, stageMarkers, withStageFixtures } from '../stages/types';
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

/**
 * 図のスイッチ・切替スイッチを描く向き。数値を重ねる図では、重ねる値と同じ時刻(`atS`。なければ最後)の状態。
 * 重ねない図は undefined(開・a で描く)。
 */
export function figureSwitchAt(stage: StageDef, fig: CircuitFigure): ((part: PlacedPart) => SwitchState | undefined) | undefined {
  if (!figureNeedsEvaluation(fig)) return undefined;
  const ctx = netlistContextOf(stage, figureDrawBoard(stage, fig));
  const t = fig.atS ?? stage.durationS;
  return (part) => switchStateAt(part, ctx, t);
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

/** 図に描く範囲(格子点。端を含む)。 */
export interface FigureArea {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 描かなかった配線・部品へ続く所: 点 (x, y) から外への向き (dx, dy)(長さ 1)。 */
export interface FigureCut extends GridPoint {
  dx: number;
  dy: number;
}

/** 回路の一部(`focus`)だけを描くための盤と印。計算には使わない(計算は回路全体)。 */
export interface FigureCrop {
  area: FigureArea;
  /** 範囲に端子が全部入る部品と、範囲の端で切った配線 */
  board: BoardState;
  /** 範囲の中の印(GND のレールの点も) */
  markers: Marker[];
  /** 続きがあることを示す所 */
  cuts: FigureCut[];
  /** この盤だけ見ると浮いているが、回路全体ではつながっている点(「つながっていない」印を出さない) */
  joined: GridPoint[];
  /** 接続の●を描く点(回路全体での接続。切った端が別の配線に乗っても●にしない) */
  junctions: GridPoint[];
  /** 切った端のうち、回路全体では何ともつながらず通り過ぎるだけの点(端の丸を描かない) */
  passing: GridPoint[];
  /** ブラックボックスの箱が範囲に入っているか(入っていなければ箱を描かない) */
  box: boolean;
}

const pointKey = (p: GridPoint): string => `${p.x},${p.y}`;

export const inArea = (a: FigureArea, p: GridPoint): boolean => p.x >= a.x0 && p.x <= a.x1 && p.y >= a.y0 && p.y <= a.y1;

/** 指定した部品の端子を囲む範囲に、1 マスの余白を付けたもの。 */
export function focusArea(board: BoardState, focus: readonly string[]): FigureArea {
  const pts = board.parts.filter((p) => focus.includes(p.id)).flatMap(terminalPositions);
  if (pts.length === 0) throw new Error(`focus の部品 ${focus.join('・')} が図のボードにありません`);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs) - 1, y0: Math.min(...ys) - 1, x1: Math.max(...xs) + 1, y1: Math.max(...ys) + 1 };
}

/** 線分のうち範囲に入る部分(格子点で切る。斜めの線は範囲の中の最後の格子点まで)。1 点も入らなければ null。 */
function clipLine(area: FigureArea, line: Pick<Wire, 'from' | 'to'>): { points: GridPoint[]; first: number; last: number } | null {
  const points = wireGridPoints(line);
  const first = points.findIndex((p) => inArea(area, p));
  if (first < 0) return null;
  let last = first;
  while (last + 1 < points.length && inArea(area, points[last + 1]!)) last++;
  return { points, first, last };
}

/** 盤と印を範囲で切り取る。`boxArea` はブラックボックスの箱(なければ省く)。 */
export function cropBoard(board: BoardState, markers: readonly Marker[], area: FigureArea, boxArea?: { x: number; y: number; w: number; h: number }): FigureCrop {
  const box = boxArea !== undefined && inArea(area, boxArea) && inArea(area, { x: boxArea.x + boxArea.w - 1, y: boxArea.y + boxArea.h - 1 });
  const usable = (id: string): boolean => box || !isBoxId(id);
  const inside = new Set(board.parts.filter((p) => usable(p.id) && terminalPositions(p).every((t) => inArea(area, t))).map((p) => p.id));
  const wires: Wire[] = [];
  const cuts: FigureCut[] = [];
  const touching: FigureCut[] = []; // 描くものが同じ点にあるときだけ出す
  const cutAt = (list: FigureCut[], p: GridPoint, dx: number, dy: number): void => {
    const len = Math.hypot(dx, dy);
    const cut = { x: p.x, y: p.y, dx: dx / len || 0, dy: dy / len || 0 };
    if (![...cuts, ...touching].some((c) => pointKey(c) === pointKey(cut) && c.dx === cut.dx && c.dy === cut.dy)) list.push(cut);
  };
  for (const w of board.wires) {
    const clip = usable(w.id) ? clipLine(area, w) : null;
    if (!clip) continue;
    const { points, first, last } = clip;
    const from = points[first]!;
    const to = points[last]!;
    if (last > first) wires.push(first === 0 && last === points.length - 1 ? w : { ...w, from: { ...from }, to: { ...to } });
    else if (first !== 0 && last !== points.length - 1) continue; // 角をかすめるだけの斜めの配線
    const list = last > first ? cuts : touching;
    const before = points[first - 1];
    const after = points[last + 1];
    if (before) cutAt(list, from, before.x - from.x, before.y - from.y);
    if (after) cutAt(list, to, after.x - to.x, after.y - to.y);
  }
  for (const part of board.parts) {
    if (inside.has(part.id) || !usable(part.id)) continue;
    const dirs = partLeadDirections(part);
    for (const t of terminalPositions(part)) {
      const d = dirs[t.name];
      if (d && inArea(area, t)) cutAt(touching, t, d.x, d.y);
    }
  }
  const cropped: BoardState = { ...board, parts: board.parts.filter((p) => inside.has(p.id)), wires };
  const kept = markers.filter((m) => inArea(area, m));
  const info = pointInfo(cropped, kept);
  cuts.push(...touching.filter((c) => info.has(pointKey(c))));

  const looseOf = (b: BoardState, m: readonly Marker[]): GridPoint[] => [...floatingEnds(b, m), ...openTerminals(b, m).map((o) => o.point)];
  const loose = new Set(looseOf(board, markers).map(pointKey));
  const whole = pointInfo(board, markers);
  return {
    area,
    board: cropped,
    markers: kept,
    cuts,
    joined: looseOf(cropped, kept).filter((p) => !loose.has(pointKey(p))),
    junctions: junctionPoints(board, markers).filter((p) => inArea(area, p) && info.has(pointKey(p))),
    passing: cuts.filter((c) => whole.get(pointKey(c))?.attached === 0).map(({ x, y }) => ({ x, y })),
    box,
  };
}

/** 図の `focus` の切り取り(なければ null)。`board` は `figureDrawBoard` の盤。 */
export function figureCrop(stage: StageDef, fig: CircuitFigure, board: BoardState): FigureCrop | null {
  if (!fig.focus) return null;
  return cropBoard(board, stageMarkers(stage, board), focusArea(board, fig.focus), stage.blackBox);
}

/** 電流の区間(回路全体で計算したもの)のうち、切り取った図に描く部分。並びは元のまま、範囲の外は null。 */
export function cropSegment(crop: FigureCrop, seg: SegmentFlow): SegmentFlow | null {
  if (seg.wireId.startsWith('lead:')) return crop.board.parts.some((p) => p.id === seg.wireId.split(':')[1]) ? seg : null;
  if (seg.wireId !== 'rail' && !crop.board.wires.some((w) => w.id === seg.wireId)) return null;
  const clip = clipLine(crop.area, seg);
  if (!clip || clip.last === clip.first) return null;
  return { ...seg, from: clip.points[clip.first]!, to: clip.points[clip.last]! };
}
