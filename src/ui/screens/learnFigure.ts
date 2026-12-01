// 単元のカードの図(T143)。回路の図は learnCircuit.ts(T147)、高さの図は learnLevels.ts・挿し絵は learnIllust.ts(T148)。
import type { LessonFigure } from '../../learn/types';
import { h } from '../dom';
import { circuitFigureEl } from '../learnCircuit';
import { illustFigureEl } from '../learnIllust';
import { levelsFigureEl } from '../learnLevels';

/** `figure` の図(なければ null)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure) return null;
  switch (figure.kind) {
    case 'circuit':
      return circuitFigureEl(figure);
    case 'wave':
      return h('p', { class: 'learn-wave-todo' }, '(波形の図は準備中)');
    case 'levels':
      return levelsFigureEl(figure);
    case 'illust':
      return illustFigureEl(figure);
  }
}
