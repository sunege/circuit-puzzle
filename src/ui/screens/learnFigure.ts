// 単元のカードの図(T143)。回路の図は learnCircuit.ts(T147)、高さの図・挿し絵は T148。
import type { LessonFigure } from '../../learn/types';
import { circuitFigureEl } from '../learnCircuit';

/** `figure` の図(なければ null)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure || figure.kind !== 'circuit') return null;
  return circuitFigureEl(figure);
}
