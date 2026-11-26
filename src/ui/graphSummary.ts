import type { Evaluation } from '../stages/evaluate';
import type { Target } from '../judge/judge';
import type { StageDef } from '../stages/types';

export interface RippleSummary {
  average: number;
  targetAverage: number;
  ripple: number;
  rippleMax: number;
  averageOk: boolean;
  rippleOk: boolean;
}

/** ripple の面の「平均」と「リップル」の表示用の値。ripple でない面・判定がない(検証エラー)ときは null。 */
export function rippleSummary(stage: StageDef, target: Target, evaluation: Evaluation): RippleSummary | null {
  const spec = stage.judge;
  const result = evaluation.judge;
  if (spec.type !== 'ripple' || !result || target.average === undefined) return null;
  if (result.average === undefined || result.ripple === undefined) return null;
  return {
    average: result.average,
    targetAverage: target.average,
    ripple: result.ripple,
    rippleMax: spec.rippleMaxV,
    averageOk: result.error <= spec.tolerance,
    rippleOk: result.ripple <= spec.rippleMaxV,
  };
}

/** 「平均 4.05 V(目標 4.06 V)✓」「リップル 0.33 V(上限 0.4 V)✓」の 2 項目。条件を満たした項目に ✓、満たさない項目に ✗。 */
export function rippleParts(r: RippleSummary): { text: string; ok: boolean }[] {
  const v = (x: number): string => `${Number(x.toPrecision(3))} V`;
  return [
    { text: `平均 ${v(r.average)}(目標 ${v(r.targetAverage)})${r.averageOk ? '✓' : '✗'}`, ok: r.averageOk },
    { text: `リップル ${v(r.ripple)}(上限 ${v(r.rippleMax)})${r.rippleOk ? '✓' : '✗'}`, ok: r.rippleOk },
  ];
}

export function formatRippleSummary(r: RippleSummary): string {
  return rippleParts(r)
    .map((p) => p.text)
    .join('・');
}
