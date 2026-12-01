// 単元のカードの図(T143)。
import { EMPTY_BOARD } from '../../board/model';
import { getLessonStage } from '../../learn/stages';
import type { LessonFigure } from '../../learn/types';
import { withStageFixtures } from '../../stages/types';
import { h } from '../dom';
import { staticBoardSvg } from '../staticBoard';

/** `figure` の図(なければ null)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure) return null;
  const stage = getLessonStage(figure.stage);
  const board = withStageFixtures(stage, figure.show === 'fixed' ? EMPTY_BOARD : stage.reference);
  return h('div', { class: 'learn-figure' }, staticBoardSvg(stage, board, '回路の図'));
}
