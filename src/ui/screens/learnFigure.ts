// 単元のカードの図(T143)。回路の図は learnCircuit.ts(T147)、高さの図は learnLevels.ts・挿し絵は learnIllust.ts(T148)。
import type { LessonFigure } from '../../learn/types';
import { bodeFigureEl } from '../learnBode';
import { circuitFigureEl } from '../learnCircuit';
import { illustFigureEl } from '../learnIllust';
import { waveFigureEl } from '../learnWave';
import { levelsFigureEl } from '../learnLevels';
import { plotFigureEl } from '../learnPlot';
import { phasorFigureEl } from '../learnPhasor';
import { symbolFigureEl } from '../learnSymbol';
import { tableFigureEl } from '../learnTable';

/** `figure` の図(なければ null)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure) return null;
  switch (figure.kind) {
    case 'circuit':
      return circuitFigureEl(figure);
    case 'wave':
      return waveFigureEl(figure);
    case 'levels':
      return levelsFigureEl(figure);
    case 'illust':
      return illustFigureEl(figure);
    case 'table':
      return tableFigureEl(figure);
    case 'symbol':
      return symbolFigureEl(figure);
    case 'plot':
      return plotFigureEl(figure);
    case 'phasor':
      return phasorFigureEl(figure);
    case 'bode':
      return bodeFigureEl(figure);
  }
}
