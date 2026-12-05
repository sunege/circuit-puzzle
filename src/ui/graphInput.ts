// エフェクターの面(inputSource のある音の面)のグラフの「入力」の線。凡例で出し隠しする(面を開いているあいだだけ覚える)。
import { ENVELOPE_BINS } from '../judge/judge';
import { envelopeBins } from '../judge/envelope';
import { inputWave } from '../stages/inputWave';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';
import { envelopeBand } from './graphEnvelope';
import type { EnvelopeBand } from './graphEnvelope';

/** グラフに渡す入力の線(目標と同じ区間数の包絡線の帯。上と下の 2 本の輪郭線で描く)。 */
export interface InputLine {
  band: EnvelopeBand;
  hidden: boolean;
  toggle: () => void;
}

/** 面の入力の包絡線の帯(inputSource のない面は null)。 */
export function inputBand(stage: StageDef): EnvelopeBand | null {
  const w = inputWave(stage);
  return w ? envelopeBand(envelopeBins(w.times, w.values, stage.durationS, ENVELOPE_BINS), stage.durationS) : null;
}

/** 入力の輪郭線(上と下)。塗りなしなので出力の塗りを隠さない。pts は点列 → 座標の文字列。 */
export function inputOutlines(band: EnvelopeBand, pts: (series: EnvelopeBand['hi']) => string[]): SVGElement[] {
  return [band.hi, band.lo].map((series) => s('polyline', { class: 'g-input', points: pts(series).join(' ') }));
}
