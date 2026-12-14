// 単元の関数のグラフ(T322): PlotFigure を svg にする。見た目は波形の図(learnWave.ts)に合わせる。
import { plotData } from '../learn/plot';
import type { PlotData, Tick } from '../learn/plot';
import type { PlotCurve, PlotFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';
import { circleEls, circleWidth } from './learnPlotCircle';
import { WAVE_FONT, WAVE_H, WAVE_W, placeMarkTexts, plotFor, textWidth } from './learnWavePlace';
import type { Box, MarkInput } from './learnWavePlace';

export interface PlotFrame {
  plot: Box; // 描く枠(px)
  px(x: number): number;
  py(y: number): number;
  zeroX: number | null; // x = 0 の縦の線の px(範囲の外なら null)
  zeroY: number | null; // y = 0 の横の線の px(範囲の外なら null)
}

/** 値 → px の変換と、座標軸の位置 */
export function plotFrame(fig: PlotFigure, data: PlotData): PlotFrame {
  const base = plotFor(data.yTicks.map((t) => t.label));
  const shift = fig.circle ? circleWidth(data.yRange) : 0; // 左の単位円のぶん右へ(ゲート 71)
  const plot = { ...base, x0: base.x0 + shift, x1: base.x1 + shift };
  const { from, to } = fig.x;
  const [lo, hi] = data.yRange;
  const px = (x: number): number => plot.x0 + ((x - from) / (to - from)) * (plot.x1 - plot.x0);
  const py = (y: number): number => plot.y1 - ((y - lo) / (hi - lo)) * (plot.y1 - plot.y0);
  return { plot, px, py, zeroX: from <= 0 && 0 <= to ? px(0) : null, zeroY: lo <= 0 && 0 <= hi ? py(0) : null };
}

type Point = { x: number; y: number };

/** 曲線を、null で切った点の列(px)に分ける */
export function plotSegments(xs: readonly number[], ys: readonly (number | null)[], frame: Pick<PlotFrame, 'px' | 'py'>): Point[][] {
  const out: Point[][] = [];
  let now: Point[] = [];
  ys.forEach((y, i) => {
    if (y !== null) {
      now.push({ x: frame.px(xs[i]!), y: frame.py(y) });
      return;
    }
    if (now.length > 0) out.push(now);
    now = [];
  });
  if (now.length > 0) out.push(now);
  return out;
}

const num = (v: number): string => String(Math.round(v * 10) / 10);
const pathOf = (segments: readonly Point[][]): string =>
  segments.map((seg) => seg.map((p, k) => `${k === 0 ? 'M' : 'L'}${num(p.x)} ${num(p.y)}`).join('')).join('');

type Anchor = 'start' | 'middle' | 'end';
/** 枠の端の目盛りの札は、枠の内側へ寄せる */
const tickAnchor = (x: number, plot: Box): Anchor => (x < plot.x0 + 6 ? 'start' : x > plot.x1 - 6 ? 'end' : 'middle');

/** 横の目盛りの札が重ならないように、何本おきに書くかを決めて、書く札だけ返す(0 の札は残す) */
export function xTickLabels(ticks: readonly Tick[], frame: Pick<PlotFrame, 'px' | 'plot'>): Tick[] {
  const origin = Math.max(0, ticks.findIndex((t) => t.value === 0));
  const span = (t: Tick): [number, number] => {
    const x = frame.px(t.value);
    const w = textWidth(t.label);
    const anchor = tickAnchor(x, frame.plot);
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return [left, left + w];
  };
  for (let stride = 1; ; stride++) {
    const kept = ticks.filter((_, i) => (i - origin) % stride === 0);
    if (kept.every((t, i) => i === 0 || span(t)[0] - span(kept[i - 1]!)[1] >= 4)) return kept;
  }
}

const curveClass = (c: PlotCurve, i: number): string => `c${i}${c.dash ? ' dash' : ''}`;

function ariaLabel(fig: PlotFigure): string {
  const names = fig.curves.flatMap((c) => (c.label !== undefined ? [c.label] : []));
  const head = names.length > 0 ? `関数のグラフ: ${names.join('、')}` : '関数のグラフ';
  return [head, ...(fig.marks ?? []).map((m) => m.text)].join('、');
}

let clipCount = 0; // clipPath の id は画面の中で重ならないようにする

function plotSvg(fig: PlotFigure): SVGSVGElement {
  const data = plotData(fig);
  const frame = plotFrame(fig, data);
  const { plot, px, py, zeroX, zeroY } = frame;
  const { x0, y0, x1, y1 } = plot;
  const width = WAVE_W + (fig.circle ? circleWidth(data.yRange) : 0);
  const svg = s('svg', { class: `plot-svg${fig.circle ? ' has-circle' : ''}`, viewBox: `0 0 ${num(width)} ${WAVE_H}`, role: 'img', 'aria-label': ariaLabel(fig) });
  const text = (cls: string, x: number, y: number, anchor: Anchor, content: string): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': WAVE_FONT, 'text-anchor': anchor }, content);
  const line = (cls: string, ax: number, ay: number, bx: number, by: number): SVGLineElement =>
    s('line', { class: cls, x1: ax, y1: ay, x2: bx, y2: by });

  // 目盛りと格子、座標軸
  for (const t of data.xTicks) svg.append(line('pl-grid', px(t.value), y0, px(t.value), y1));
  for (const t of xTickLabels(data.xTicks, frame)) {
    const x = px(t.value);
    svg.append(text('pl-tick', x, y1 + 15, tickAnchor(x, plot), t.label));
  }
  for (const t of data.yTicks) {
    const y = py(t.value);
    svg.append(line('pl-grid', x0, y, x1, y));
    svg.append(s('text', { class: 'pl-tick', x: x0 - 5, y, 'font-size': WAVE_FONT, 'text-anchor': 'end', 'dominant-baseline': 'central' }, t.label));
  }
  if (zeroX !== null) svg.append(line('pl-zero', zeroX, y0, zeroX, y1));
  if (zeroY !== null) svg.append(line('pl-zero', x0, zeroY, x1, zeroY));
  if (fig.circle && zeroY !== null) {
    const { angle } = fig.circle;
    svg.append(...circleEls(fig.circle, data.yRange, { zeroY, pointX: px(angle), pointY: py(Math.sin(angle)) }));
  }
  if (fig.x.label !== undefined) svg.append(text('pl-axis', x1, WAVE_H - 4, 'end', fig.x.label));
  const taken: Box[] = [];
  if (fig.y?.label !== undefined) {
    svg.append(text('pl-axis', 4, y0 - 10, 'start', fig.y.label));
    taken.push({ x0: 4, y0: 0, x1: 4 + textWidth(fig.y.label), y1: y0 - 8 });
  }

  // 印の破線(線より先に)
  const marks = fig.marks ?? [];
  for (const m of marks) {
    if (m.x !== undefined) svg.append(line('pl-mark', px(m.x), m.y !== undefined ? py(m.y) : y0, px(m.x), y1));
    if (m.y !== undefined) svg.append(line('pl-mark', m.x !== undefined ? px(m.x) : x0, py(m.y), m.x !== undefined ? x0 : x1, py(m.y)));
  }

  // 曲線(枠で切る。端の線が半分に欠けないよう、切る枠は少し広げる)
  const clipId = `pl-clip-${++clipCount}`;
  svg.append(s('clipPath', { id: clipId }, s('rect', { x: x0 - 1.5, y: y0 - 1.5, width: x1 - x0 + 3, height: y1 - y0 + 3 })));
  const segments = data.curves.map((ys) => plotSegments(data.xs, ys, frame));
  const lines = s('g', { 'clip-path': `url(#${clipId})` });
  fig.curves.forEach((c, i) => lines.append(s('path', { class: `pl-line ${curveClass(c, i)}`, d: pathOf(segments[i]!) })));
  svg.append(lines);

  // 印の点と文字
  const input: MarkInput[] = marks.map((m) => ({ t: m.x, v: m.y, text: m.text }));
  const placed = placeMarkTexts(input, { px, py }, plot, width, WAVE_FONT, segments.flat(), taken);
  marks.forEach((m, i) => {
    if (m.x !== undefined && m.y !== undefined) svg.append(s('circle', { class: 'pl-dot', cx: px(m.x), cy: py(m.y), r: 4 }));
    const p = placed[i]!;
    svg.append(text('pl-mark-text', p.x, p.y, p.anchor, m.text));
  });
  return svg;
}

/** label のある曲線の、線の見本と名前(見た目は波形の図の凡例と同じ) */
function legendEl(curves: readonly PlotCurve[]): HTMLElement | null {
  const items = curves.flatMap((c, i) =>
    c.label !== undefined ? [h('li', {}, h('span', { class: `wave-sample ${curveClass(c, i)}`, 'aria-hidden': 'true' }), c.label)] : [],
  );
  return items.length > 0 ? h('ul', { class: 'wave-legend' }, ...items) : null;
}

export function plotFigureEl(fig: PlotFigure): HTMLElement {
  return h(
    'figure',
    { class: 'learn-figure learn-plot' },
    plotSvg(fig),
    legendEl(fig.curves),
    figCaption(fig.caption),
  );
}
