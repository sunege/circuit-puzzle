// エフェクターの面(inputSource のある音の面)のグラフの「入力」の線。凡例で出し隠しする(面を開いているあいだだけ覚える)。
import { inputWave } from '../stages/inputWave';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';
import type { Series } from './graphRange';

/** グラフに渡す入力の線(values は 0〜durationS を等間隔に並べた値)。 */
export interface InputLine {
  series: Series;
  hidden: boolean;
  toggle: () => void;
}

/** 面の入力の点列(inputSource のない面は null)。 */
export function inputSeries(stage: StageDef): Series | null {
  const w = inputWave(stage);
  return w ? { t0: 0, t1: stage.durationS, values: w.values } : null;
}

/** 入力の線を描く(細い線。目標・出力・直前・試しと色で見分ける)。 */
export function inputPolyline(points: string[]): SVGElement {
  return s('polyline', { class: 'g-input', points: points.join(' ') });
}
