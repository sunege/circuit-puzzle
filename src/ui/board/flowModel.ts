import { wireFlows } from '../../board/wireFlow';
import type { SegmentFlow } from '../../board/wireFlow';
import { withFixedParts } from '../../board/model';
import type { BoardState } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import type { Evaluation } from '../../stages/evaluate';

// 電流の流れの見せ方を決める純粋な部分(T66)。DOM には触れない。

/** 前計算する時刻の数(最初と最後を含めて観測時間を等分する) */
export const FLOW_STEPS = 60;
/** 流れの速さ [px/s] の下限と上限の幅。v = FLOW_V_MIN + FLOW_V_SPAN × (0〜1) */
export const FLOW_V_MIN = 20;
export const FLOW_V_SPAN = 100;
/** これより小さい電流は流れていないとみなす下限の絶対値 [A] */
export const FLOW_I_FLOOR = 1e-6;

/**
 * 測定した盤面の、`FLOW_STEPS` 個の時刻ぶんの区間の電流。frames[k] の並びはどの k でも同じ(区間の添字で対応する)。
 * 評価に sim も pointNodes もなければ null。
 */
export function flowFrames(stage: StageDef, board: BoardState, evaluation: Evaluation, steps = FLOW_STEPS): SegmentFlow[][] | null {
  const { sim, pointNodes } = evaluation;
  if (!sim || !pointNodes) return null;
  const full = withFixedParts(stage.fixedParts, board);
  const markers = stageMarkers(stage);
  const last = sim.times.length - 1;
  const frames: SegmentFlow[][] = [];
  for (let k = 0; k < steps; k++) {
    const n = steps <= 1 ? last : Math.round((k / (steps - 1)) * last);
    frames.push(wireFlows(full, markers, sim, pointNodes, Math.max(0, n)));
  }
  return frames;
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

/** 時刻 t [s](0〜durationS)に最も近い前計算の添字 */
export function frameIndex(t: number, durationS: number, steps = FLOW_STEPS): number {
  if (steps <= 1 || !(durationS > 0)) return 0;
  return Math.min(steps - 1, Math.max(0, Math.round((t / durationS) * (steps - 1))));
}
