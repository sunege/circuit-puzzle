// 単元のカードの図(T143)。回路の図は learnCircuit.ts(T147)、高さの図は learnLevels.ts・挿し絵は learnIllust.ts(T148)。
import type { LessonFigure, SingleFigure } from '../../learn/types';
import { h } from '../dom';
import { bodeFigureEl } from '../learnBode';
import { blocksFigureEl } from '../learnBlocks';
import { circuitFigureEl } from '../learnCircuit';
import { illustFigureEl } from '../learnIllust';
import { figCaption } from '../learnInline';
import { waveFigureEl } from '../learnWave';
import { levelsFigureEl } from '../learnLevels';
import { plotFigureEl } from '../learnPlot';
import { phasorFigureEl } from '../learnPhasor';
import { polesFigureEl } from '../learnPoles';
import { responseFigureEl } from '../learnResponse';
import { spectrumFigureEl } from '../learnSpectrum';
import { symbolFigureEl } from '../learnSymbol';
import { tableFigureEl } from '../learnTable';

function singleEl(figure: SingleFigure): HTMLElement {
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
    case 'poles':
      return polesFigureEl(figure);
    case 'response':
      return responseFigureEl(figure);
    case 'spectrum':
      return spectrumFigureEl(figure);
    case 'blocks':
      return blocksFigureEl(figure);
  }
}

/** `figure` の図(なければ null)。pair は `figure.learn-figure.learn-pair` に 2 つを横に並べる(ゲート 71)。 */
export function figureEl(figure: LessonFigure | undefined): HTMLElement | null {
  if (!figure) return null;
  if (figure.kind !== 'pair') return singleEl(figure);
  const row = h('div', { class: 'learn-pair-row' }, ...figure.figures.map((f) => h('div', { class: `learn-pair-item is-${f.kind}` }, singleEl(f))));
  return h('figure', { class: 'learn-figure learn-pair' }, row, figCaption(figure.caption));
}
