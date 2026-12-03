// グラフの測定点ごとの種類・名前・軸・出し隠し(graph.ts から分けた。T184)。
// パズルの面・単元の面は面の stage.probes から、実験室・ブラックボックスは測った評価の並びから決める
// (実験室は電圧の測定点の後ろに電流計の電流が入る。T183)。
import type { Evaluation } from '../stages/evaluate';
import type { StageDef } from '../stages/types';
import { measuresOnly } from '../stages/blackBox';
import { axisUnit, isMixedUnits } from './graphAxes';
import type { AxisSide, ProbeKind, Unit } from './graphAxes';
import { isProbeHidden } from './labView';
import type { LabGraphView } from './labView';

/** 測定点 1 つの種類と名前。 */
export interface ProbeDesc {
  kind: ProbeKind;
  label: string;
}

/** 線の並び(出力か試し)ごとの、測定点の見方。 */
export interface ProbeSet {
  desc: ProbeDesc[];
  /** p 本目を隠すか(線・範囲・札・丸を出さない)。 */
  hidden(p: number): boolean;
  side(p: number): AxisSide;
  /** 凡例を押したときに渡す電流計の名前(実験室の電流だけ。名前で出し隠しを覚える)。 */
  current(p: number): string | undefined;
}

export interface GraphProbes {
  out: ProbeSet;
  live: ProbeSet;
  /** 電圧と電流を両方持つ(電流を右の mA の軸で描く)。 */
  mixed: boolean;
  unit(side: AxisSide): Unit;
}

export interface GraphProbesInput {
  stage: StageDef;
  measured: Evaluation | null;
  live: Evaluation | null | undefined;
  view: LabGraphView | undefined;
  /** 凡例で出し隠しする面か(実験室・単元の面で測定点が 2 つ以上)。 */
  toggles: boolean;
}

/** 面の測定点の並び。 */
const stageDescs = (stage: StageDef): ProbeDesc[] => stage.probes.map((p, i) => ({ kind: p.kind, label: p.label ?? `OUT${i + 1}` }));

/** 評価の測定点の並び(実験室)。評価の名前がなければ面の名前。 */
function evalDescs(stage: StageDef, ev: Evaluation | null | undefined): ProbeDesc[] {
  const base = stageDescs(stage);
  if (!ev || ev.probes.length === 0) return base;
  return ev.probes.map((p, i) => ({ kind: p.kind, label: ev.probeLabels[i] ?? base[i]?.label ?? `OUT${i + 1}` }));
}

/** 出力・試しの線の、測定点ごとの種類・軸・出し隠し。 */
export function graphProbes(input: GraphProbesInput): GraphProbes {
  const { stage, view } = input;
  const lab = stage.lab === true;
  const byEval = measuresOnly(stage);
  const outDesc = byEval ? evalDescs(stage, input.measured ?? input.live) : stageDescs(stage);
  const liveDesc = byEval ? evalDescs(stage, input.live ?? input.measured) : outDesc;
  const kinds = [...outDesc, ...liveDesc].map((d) => d.kind);
  const mixed = isMixedUnits(kinds);
  const set = (desc: ProbeDesc[]): ProbeSet => {
    const current = (p: number): string | undefined => (lab && desc[p]?.kind === 'current' ? desc[p].label : undefined);
    return {
      desc,
      hidden: (p) => input.toggles && isProbeHidden(view, p, current(p)),
      side: (p) => (mixed && desc[p]?.kind === 'current' ? 'right' : 'left'),
      current,
    };
  };
  return { out: set(outDesc), live: set(liveDesc), mixed, unit: (side) => axisUnit(kinds, side) };
}
