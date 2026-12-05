// 音の面(sound)の固定の信号源(inputSource)の波。シミュレーションも測定もいらない(信号源の式を刻みごとに計算するだけ)。
import { sourceEmf } from '../sim/source';
import type { StageDef } from './types';

export interface InputWave {
  times: Float64Array;
  values: Float64Array;
}

/** 入力の波(0〜durationS を dtS 刻み。点の数は durationS / dtS + 1)。inputSource のない面は null。 */
export function inputWave(stage: StageDef): InputWave | null {
  const part = stage.inputSource === undefined ? undefined : stage.fixedParts.find((p) => p.id === stage.inputSource);
  if (!part || part.type !== 'acSource' || !part.params) return null;
  const dt = stage.dtS ?? 1e-3;
  const n = Math.round(stage.durationS / dt);
  const times = new Float64Array(n + 1);
  const values = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    times[i] = i * dt;
    values[i] = sourceEmf(part.params, times[i]);
  }
  return { times, values };
}

/** 入力の |値| の最大(inputSource のない面は 0)。 */
export function inputPeakV(stage: StageDef): number {
  const w = inputWave(stage);
  return w ? w.values.reduce((m, v) => Math.max(m, Math.abs(v)), 0) : 0;
}
