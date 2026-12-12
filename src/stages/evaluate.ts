import { validateBoard } from '../board/model';
import type { BoardState } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { judge } from '../judge/judge';
import type { JudgeResult } from '../judge/judge';
import type { Probe } from '../sim/probe';
import { simulate } from '../sim/transient';
import type { PenSpec } from '../sim/pen';
import { tracerCurves } from '../sim/tracer';
import type { IvCurve, TracerSpec } from '../sim/tracer';
import type { NodeId, SimResult } from '../sim/types';
import { labStageDt } from './lab';
import { partHeat, partIdOf } from './burn';
import type { Burn, Hot } from './burn';
import { boardCost } from './cost';
import { getTarget } from './target';
import { activeProbes, constraintsOf, measuredProbes, netlistContextOf, withStageFixtures } from './types';
import type { StageDef } from './types';

export interface Evaluation {
  issues: string[]; // 検証エラー(範囲外・上限超え・許されない値など)。空でなければ sim/judge は null
  sim: SimResult | null;
  judge: JudgeResult | null;
  probes: Probe[];
  /** probes と同じ並びの測定点の名前(消した測定点は含まない。T90)。issues があれば空 */
  probeLabels: string[];
  pointNodes: Record<string, NodeId> | null; // 格子点 "x,y" → 節点(テスター用)。issues があれば null
  playerCost: number;
  /** 焼けた部品(T102。issues があれば空)。見せるだけで、シミュレーションと judge は変えない */
  burned: Burn[];
  /** 熱くなった部品(T134。限度の BURN_HOT_RATIO 以上・焼けていない。issues があれば空) */
  hot: Hot[];
  /** カーブトレーサー(T292)の I-V の線。盤にトレーサーがあるときだけ(なければ・issues があれば null) */
  ivCurves: IvCurve[] | null;
  /** お絵かきペン(T297)の絵(格子点の列)。盤にペンがあるときだけ(なければ・issues があれば null) */
  penPicture: readonly (readonly [number, number])[] | null;
  /** お絵かきペン(T297)の観測時間の間の周の数(T299。XY の点の数に使う)。盤にペンがあるときだけ(なければ・issues があれば null) */
  penLoops: number | null;
}

/** 盤のペン(1 個まで)の絵。なければ null */
function pictureOf(elements: readonly { kind: string }[]): readonly (readonly [number, number])[] | null {
  const spec = elements.find((e): e is PenSpec => e.kind === 'pen');
  return spec ? spec.points : null;
}

/** 盤のペン(1 個まで)の周の数。なければ null */
function loopsOf(elements: readonly { kind: string }[]): number | null {
  const spec = elements.find((e): e is PenSpec => e.kind === 'pen');
  return spec ? spec.loops : null;
}

/** 盤のトレーサー(1 個まで)が掃いた I-V の線。なければ null */
function curvesOf(elements: readonly { kind: string }[], sim: SimResult): IvCurve[] | null {
  const spec = elements.find((e): e is TracerSpec => e.kind === 'tracer');
  return spec ? tracerCurves(sim, spec) : null;
}

/** 盤面(固定部品込み)を検証 → ネットリスト → シミュレーション → 判定する。UI もテストもこれを使う。 */
export function evaluateBoard(stage: StageDef, board: BoardState): Evaluation {
  const full = withStageFixtures(stage, board); // 固定部品が欠けていても評価できるようにする
  const playerCost = boardCost(full);
  const issues = validateBoard(full, constraintsOf(stage));
  if (issues.length > 0) return { issues, sim: null, judge: null, probes: [], probeLabels: [], pointNodes: null, playerCost, burned: [], hot: [], ivCurves: null, penPicture: null, penLoops: null };

  const { netlist, probes, pointNodes } = boardToNetlist(full, netlistContextOf(stage, full));
  const dt = stage.lab ? labStageDt(stage, full) : stage.dtS; // 実験室は信号源の周波数に合わせる(T124)。回路例は面の刻み(T242)
  const sim = simulate(netlist, { duration: stage.durationS, dt, ...(stage.thermalNoise ? { thermalNoise: { seed: 1 } } : {}) });
  // 判定には電圧の測定点だけ(実験室の電流計は後ろに足してある。T183)
  const result = judge({ spec: stage.judge, target: getTarget(stage), result: sim, probes: probes.slice(0, activeProbes(stage, full).length), playerCost });
  const heat = partHeat(netlist, sim, dt ?? 1e-3, partIdOf, new Set(full.parts.filter((p) => p.type === 'speaker').map((p) => p.id)));
  return { issues, sim, judge: result, probes, probeLabels: measuredProbes(stage, full).map((p) => p.label), pointNodes, playerCost, burned: heat.burned, hot: heat.hot, ivCurves: curvesOf(netlist.elements, sim), penPicture: pictureOf(netlist.elements), penLoops: loopsOf(netlist.elements) };
}
