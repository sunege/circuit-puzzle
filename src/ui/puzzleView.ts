// パズルの面のグラフに、電圧の拡大・上下の移動・水平カーソルを出す面か(T256)。純粋。
import type { StageDef } from '../stages/types';

/** 波形を時間で描くパズルの面(自作の問題を含む)。実験室・単元の面・ブラックボックス・論理・キャリア(包絡線)の面は含まない。 */
export function canViewPuzzle(stage: StageDef): boolean {
  if (stage.lab === true || stage.lesson === true) return false;
  const type = stage.judge.type;
  return type === 'waveform' || type === 'ripple' || type === 'oscillation';
}
