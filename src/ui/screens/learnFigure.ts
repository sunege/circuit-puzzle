// 単元のカードの図(T143)。回路の図だけ(高さの図・挿し絵は T148、数値などの重ねは T147)。
import { figureBoard } from '../../learn/figure';
import { getLessonStage } from '../../learn/stages';
import type { LessonFigure } from '../../learn/types';
import { withStageFixtures } from '../../stages/types';
import { h } from '../dom';
import { staticBoardSvg } from '../staticBoard';

/** `figure` の図(なければ null)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure || figure.kind !== 'circuit') return null;
  const stage = getLessonStage(figure.stage);
  const board = withStageFixtures(stage, figureBoard(stage, figure));
  return h('div', { class: 'learn-figure' }, staticBoardSvg(stage, board, '回路の図'));
}
