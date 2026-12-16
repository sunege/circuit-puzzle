// 単元のスペクトルの図(T331): SpectrumFigure を svg にする。見た目は周波数特性の図(learnBode.ts)に合わせる。
import { spectrumFigureData, spectrumLabel } from '../learn/spectrum';
import { getLessonStage, isLessonStageId } from '../learn/stages';
import type { SpectrumFigure } from '../learn/types';
import { getStage } from '../stages';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';
import { WAVE_FONT, WAVE_H, WAVE_W, plotFor } from './learnWavePlace';

const BAR_RATIO = 0.55; // 1 本ぶんの幅のうち、塗った棒が占める割合
const BAR_MAX = 24;
const EXPECT_PAD = 2; // 理論の枠は、塗った棒より左右にこれだけ太い
const CROWDED = 12; // 倍の数がこれより多いと、横の札がくっつくので字を小さくする

function spectrumSvg(fig: SpectrumFigure): SVGSVGElement {
  // 図の検証は単元の面だけを通す。基本の面は、プレビューで figureEl に直接渡すとき用
  const stage = isLessonStageId(fig.stage) ? getLessonStage(fig.stage) : getStage(fig.stage);
  const data = spectrumFigureData(stage, fig);
  const plot = plotFor(data.yTicks.map((t) => t.label));
  const { x0, y0, x1, y1 } = plot;
  const slot = (x1 - x0) / fig.harmonics;
  const width = Math.min(BAR_MAX, slot * BAR_RATIO);
  const center = (i: number): number => x0 + slot * (i + 0.5);
  const py = (v: number): number => y1 - (v / data.yMax) * (y1 - y0);

  const svg = s('svg', { class: 'spectrum-svg', viewBox: `0 0 ${WAVE_W} ${WAVE_H}`, role: 'img', 'aria-label': spectrumLabel(fig, data.amps) });
  const text = (cls: string, x: number, y: number, anchor: 'start' | 'middle' | 'end', content: string): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': WAVE_FONT, 'text-anchor': anchor }, content);
  const bar = (cls: string, i: number, v: number, w: number): SVGRectElement =>
    s('rect', { class: cls, x: center(i) - w / 2, y: py(v), width: w, height: y1 - py(v) });

  for (const t of data.yTicks) {
    const y = py(t.value);
    svg.append(s('line', { class: t.value === 0 ? 'sp-zero' : 'sp-grid', x1: x0, y1: y, x2: x1, y2: y }));
    svg.append(s('text', { class: 'sp-tick', x: x0 - 5, y, 'font-size': WAVE_FONT, 'text-anchor': 'end', 'dominant-baseline': 'central' }, t.label));
  }
  data.amps.forEach((v, i) => svg.append(bar('sp-bar', i, v, width)));
  (fig.expect ?? []).forEach((v, i) => svg.append(bar('sp-expect', i, v, width + 2 * EXPECT_PAD)));
  const numberFont = fig.harmonics > CROWDED ? WAVE_FONT - 2 : WAVE_FONT;
  for (let i = 0; i < fig.harmonics; i++) {
    svg.append(s('text', { class: 'sp-tick', x: center(i), y: y1 + 15, 'font-size': numberFont, 'text-anchor': 'middle' }, String(i + 1)));
  }
  svg.append(text('sp-axis', 4, y0 - 10, 'start', '振幅 [V]'));
  svg.append(text('sp-axis', x1, WAVE_H - 4, 'end', `何倍の音(1 = ${fig.fundamental} Hz)`));
  return svg;
}

/** 理論の棒を重ねたときだけ、塗りと枠の見本を出す */
function legendEl(fig: SpectrumFigure): HTMLElement | null {
  if (!fig.expect) return null;
  const item = (cls: string, name: string): HTMLElement => h('li', {}, h('span', { class: `sp-sample ${cls}`, 'aria-hidden': 'true' }), name);
  return h('ul', { class: 'wave-legend' }, item('measured', 'シミュレータの計算'), item('theory', '理論'));
}

export function spectrumFigureEl(fig: SpectrumFigure): HTMLElement {
  return h(
    'figure',
    { class: 'learn-figure learn-spectrum' },
    spectrumSvg(fig),
    legendEl(fig),
    figCaption(fig.caption),
  );
}
