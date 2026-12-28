// パズルの面のグラフに、電圧の拡大・上下の移動・水平カーソル(T256)とオシロ(T257)を出す面か。純粋。
import { isBlackBoxStage } from '../stages/blackBox';
import type { StageDef } from '../stages/types';
import { axisUnit, kindsOf } from './graphAxes';

/** パズルの面(実験室・単元の面を除く)で、左の縦軸が電圧か(電流だけのグラフは mA)。 */
const puzzleVoltAxis = (stage: StageDef): boolean => stage.lab !== true && stage.lesson !== true && axisUnit(kindsOf(stage), 'left').label === 'V';

/**
 * 左の軸が電圧の、波形を時間で描くパズルの面(自作の問題を含む)。
 * 実験室・単元の面・ブラックボックス・論理・キャリア(包絡線)の面・電流だけを測る面は含まない。
 */
export function canViewPuzzle(stage: StageDef): boolean {
  const type = stage.judge.type;
  return puzzleVoltAxis(stage) && (type === 'waveform' || type === 'ripple' || type === 'oscillation');
}

/** 「オシロ」を出す面(T257): 実験室(T385)、canViewPuzzle の面と、ブラックボックス(T257)・論理の判定(T306)のパズルの面(左の軸が電圧なら)。 */
export function canScope(stage: StageDef): boolean {
  return stage.lab === true || canViewPuzzle(stage) || (puzzleVoltAxis(stage) && (isBlackBoxStage(stage) || stage.judge.type === 'logic'));
}
