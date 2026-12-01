import { partTerminalCurrents, sampleIndex, wireFlows } from '../../board/wireFlow';
import type { SegmentFlow } from '../../board/wireFlow';
import type { BoardState } from '../../board/model';
import { partLeadFlows } from '../../board/partLeads';
import { isBoxId } from '../../board/blackBox';
import { stageMarkers, withStageFixtures } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import type { Evaluation } from '../../stages/evaluate';
import type { SimResult } from '../../sim/types';

// 電流の流れの見せ方を決める純粋な部分(T66)。DOM には触れない。

/** 流れの速さ [px/s] の下限と上限の幅。v = FLOW_V_MIN + FLOW_V_SPAN × (0〜1) */
export const FLOW_V_MIN = 20;
export const FLOW_V_SPAN = 100;
/** これより小さい電流は流れていないとみなす下限の絶対値 [A] */
export const FLOW_I_FLOOR = 1e-6;

/** 電流の大きさの目安(iMax)を測るときに見るステップの数の上限 */
export const FLOW_SCALE_SAMPLES = 2000;

/** 測定した盤面の、時刻ごとの区間の電流(T83 から、その時刻のぶんだけその場で求める)。 */
export interface FlowSource {
  /** 区間の並び(どの時刻でも同じ並び。電流は時刻 0 のもの) */
  segments: readonly SegmentFlow[];
  /** 速さの基準にする電流の大きさ [A] */
  iMax: number;
  /** 時刻 t [s] に最も近いステップ(`sampleIndex`)の区間の電流。同じステップは使い回す(同じ配列を返す)。 */
  at(t: number): readonly SegmentFlow[];
  /** `at(t)` から端子の線(`lead:`)の区間を除いたもの(電流の札・道の計算用)。同じステップは同じ配列を返す。 */
  wiresAt(t: number): readonly SegmentFlow[];
}

/** 端子の線の区間か(T158。`partLeadFlows` の wireId は `lead:` で始まる) */
export const isLeadFlow = (seg: SegmentFlow): boolean => seg.wireId.startsWith('lead:');

/**
 * 電流の大きさの目安: 部品の端子から入る電流の |最大|(全ステップのうち最大 FLOW_SCALE_SAMPLES 個を等間隔に見る)。
 * 配線の区間の電流は、たいていどこかの端子の電流を超えない。
 */
export function terminalCurrentMax(board: BoardState, sim: SimResult, samples = FLOW_SCALE_SAMPLES): number {
  const last = sim.times.length - 1;
  if (last < 0) return 0;
  const stride = Math.max(1, Math.ceil((last + 1) / samples));
  let m = 0;
  for (let n = 0; n <= last; n += stride) {
    for (const part of board.parts) for (const a of partTerminalCurrents(part, sim, n)) m = Math.max(m, Math.abs(a));
  }
  for (const part of board.parts) for (const a of partTerminalCurrents(part, sim, last)) m = Math.max(m, Math.abs(a));
  return m;
}

/** 測定した盤面の電流の元。評価に sim も pointNodes もなければ null。 */
export function flowSource(stage: StageDef, board: BoardState, evaluation: Evaluation): FlowSource | null {
  const { sim, pointNodes } = evaluation;
  if (!sim || !pointNodes) return null;
  const full = withStageFixtures(stage, board);
  const markers = stageMarkers(stage, board);
  const cache = new Map<number, SegmentFlow[]>();
  const atIndex = (n: number): SegmentFlow[] => {
    let f = cache.get(n);
    if (!f) {
      f = wireFlows(full, markers, sim, pointNodes, n).filter((seg) => !isBoxId(seg.wireId)); // ブラックボックスの中は出さない(T106)
      for (const part of full.parts) if (!isBoxId(part.id)) f.push(...partLeadFlows(part, sim, n)); // 端子の線(T158)
      cache.set(n, f);
    }
    return f;
  };
  const wireCache = new Map<number, SegmentFlow[]>();
  const wiresIndex = (n: number): SegmentFlow[] => {
    let f = wireCache.get(n);
    if (!f) {
      f = atIndex(n).filter((seg) => !isLeadFlow(seg));
      wireCache.set(n, f);
    }
    return f;
  };
  return {
    segments: atIndex(0),
    iMax: terminalCurrentMax(full, sim),
    at: (t) => atIndex(sampleIndex(sim, t)),
    wiresAt: (t) => wiresIndex(sampleIndex(sim, t)),
  };
}

/** frames の中の |電流| の最大 */
export function maxFlow(frames: readonly (readonly SegmentFlow[])[]): number {
  let m = 0;
  for (const f of frames) for (const seg of f) m = Math.max(m, Math.abs(seg.amps));
  return m;
}

/** 流れていないとみなす電流の下限 I_min */
export function minFlow(iMax: number): number {
  return Math.max(FLOW_I_FLOOR, iMax * 1e-3);
}

/** 電流の大きさ |I| に対する速さ [px/s]。I_min 未満(と I_max が小さすぎるとき)は 0。 */
export function flowSpeed(amps: number, iMax: number): number {
  const iMin = minFlow(iMax);
  const a = Math.abs(amps);
  if (!(a >= iMin) || !(iMax >= iMin)) return 0;
  const span = Math.log10(iMax / iMin);
  const r = span > 0 ? Math.log10(a / iMin) / span : 1;
  return FLOW_V_MIN + FLOW_V_SPAN * Math.min(1, Math.max(0, r));
}
