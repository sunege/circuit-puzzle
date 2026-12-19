// 図が指す面を引く(T343)。学ぶの図は単元の面、解説の図はパズルの面。描く側はここだけを使う。
import { getStage } from '../stages';
import type { StageDef } from '../stages/types';
import { explainStage } from './explain';
import { getLessonStage, isLessonStageId } from './stages';
import type { CircuitFigure, SpectrumFigure, WaveFigure } from './types';

/** 解説の `points` は波形・スペクトルの図だけに足す(回路の図に点の名前は出さない)。 */
export function figureStage(fig: CircuitFigure | WaveFigure | SpectrumFigure): StageDef {
  if (isLessonStageId(fig.stage)) return getLessonStage(fig.stage);
  return (fig.kind === 'circuit' ? undefined : explainStage(fig.stage)) ?? getStage(fig.stage);
}
