// 測定点が 3 つ以上の波形の面のグラフ(T377)の、対象の判定と段の割り付け。純粋。描くのは graphLanes.ts。
// 決まりは docs/spec/3.75-basics-and-ics.md の「測定点が 3 つ以上の波形の面のグラフ(段分け)」。
import { measuresOnly } from '../stages/blackBox';
import type { StageDef } from '../stages/types';
import { isMixedUnits, kindsOf } from './graphAxes';

/** 段の寸法 [px]。label = 左の札、axis = 下の時間軸、gap = 段の間、minLane = 本体を広げる下限。 */
export const LANE_LAYOUT = { label: 56, right: 10, top: 22, axis: 18, gap: 6, minLane: 40 } as const;

/** 段に分ける面か: 波形の判定・測定点 3 つ以上のパズルの面(実験室・単元・自作は除く)。縦軸を全段で共有するので、電圧と電流を混ぜた面も除く。 */
export function canLanes(stage: StageDef): boolean {
  if (measuresOnly(stage) || stage.lesson === true || stage.custom === true) return false;
  return stage.judge.type === 'waveform' && stage.probes.length >= 3 && !isMixedUnits(kindsOf(stage));
}

/** 上の段から順の、測定点の番号。盤のマーカーの上から順(同じ高さ・マーカーのない測定点は番号の順で後ろ)。 */
export function laneOrder(stage: Pick<StageDef, 'probes' | 'markers'>): number[] {
  const yOf = (p: number): number => {
    const probe = stage.probes[p];
    const label = probe.kind === 'voltage' ? probe.marker : undefined;
    return stage.markers.find((m) => m.label === label)?.y ?? Infinity;
  };
  const ys = stage.probes.map((_, p) => yOf(p));
  return ys.map((_, p) => p).sort((a, b) => (ys[a] === ys[b] ? a - b : ys[a] - ys[b]));
}

/** 段 1 つの上端・下端(画面の y。bottom > top)。 */
export interface LaneBox {
  top: number;
  bottom: number;
}

/** 高さ height の svg に n 段を等分する。top は凡例の下。 */
export function laneBoxes(n: number, height: number, top: number): LaneBox[] {
  const { axis, gap } = LANE_LAYOUT;
  const lh = Math.max(1, (height - top - axis - gap * (n - 1)) / n);
  return Array.from({ length: n }, (_, i) => ({ top: top + i * (lh + gap), bottom: top + i * (lh + gap) + lh }));
}

/** どの段も minLane を割らないグラフ本体の高さ [px]。 */
export const laneMinHeight = (n: number): number => LANE_LAYOUT.top + LANE_LAYOUT.axis + LANE_LAYOUT.gap * (n - 1) + LANE_LAYOUT.minLane * n;
