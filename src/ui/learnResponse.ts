// 単元の応答の図(T330): ResponseFigure を svg にする。見た目は関数のグラフ(learnPlot.ts)に合わせる。
import { responseData, responseLabel } from '../learn/response';
import type { Tick } from '../learn/plot';
import type { ResponseFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { fmtTick } from './graphGrid';
import { figCaption } from './learnInline';
import { plotSegments, xTickLabels } from './learnPlot';
import { WAVE_FONT, WAVE_H, WAVE_W, placeMarkTexts, plotFor, textWidth, timeTicks } from './learnWavePlace';
import type { Box, MarkInput } from './learnWavePlace';

const DOT_R = 3.5;

type Point = { x: number; y: number };
type Anchor = 'start' | 'middle' | 'end';

/** 時刻の目盛り(位置は波形の図と同じ)に単位を付ける。「1 ms」「0.5 s」 */
export function responseTimeTicks(tMax: number, plot: Box): Tick[] {
  const [k, unit] = tMax < 1e-3 ? [1e6, 'µs'] : tMax < 1 ? [1e3, 'ms'] : [1, 's'];
  return timeTicks(0, tMax, plot).map((t) => ({ value: t.value, label: t.value === 0 ? '0' : `${fmtTick(t.value * k)} ${unit}` }));
}

const num = (v: number): string => String(Math.round(v * 10) / 10);
const pathOf = (segments: readonly Point[][]): string =>
  segments.map((seg) => seg.map((p, k) => `${k === 0 ? 'M' : 'L'}${num(p.x)} ${num(p.y)}`).join('')).join('');

/** 丸の中と縁の点(札が丸を避けるように) */
const dotPoints = (c: Point): Point[] =>
  [-DOT_R, 0, DOT_R].flatMap((dx) => [-DOT_R, 0, DOT_R].map((dy) => ({ x: c.x + dx, y: c.y + dy })));

let clipCount = 0; // clipPath の id は画面の中で重ならないようにする

function responseSvg(fig: ResponseFigure): SVGSVGElement {
  const data = responseData(fig);
  const plot = plotFor(data.yTicks.map((t) => t.label));
  const { x0, y0, x1, y1 } = plot;
  const [lo, hi] = data.yRange;
  const px = (t: number): number => x0 + (t / fig.tMax) * (x1 - x0);
  const py = (v: number): number => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);

  const svg = s('svg', { class: 'response-svg', viewBox: `0 0 ${WAVE_W} ${WAVE_H}`, role: 'img', 'aria-label': responseLabel(fig) });
  const text = (cls: string, x: number, y: number, anchor: Anchor, content: string): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': WAVE_FONT, 'text-anchor': anchor }, content);
  const line = (cls: string, ax: number, ay: number, bx: number, by: number): SVGLineElement =>
    s('line', { class: cls, x1: ax, y1: ay, x2: bx, y2: by });

  // 目盛りと格子、座標軸
  const ticks = responseTimeTicks(fig.tMax, plot);
  for (const t of ticks) svg.append(line('rs-grid', px(t.value), y0, px(t.value), y1));
  for (const t of xTickLabels(ticks, { px, plot })) {
    const x = px(t.value);
    svg.append(text('rs-tick', x, y1 + 15, x < x0 + 6 ? 'start' : x > x1 - 12 ? 'end' : 'middle', t.label));
  }
  for (const t of data.yTicks) {
    const y = py(t.value);
    svg.append(line(t.value === 0 ? 'rs-zero' : 'rs-grid', x0, y, x1, y));
    svg.append(s('text', { class: 'rs-tick', x: x0 - 5, y, 'font-size': WAVE_FONT, 'text-anchor': 'end', 'dominant-baseline': 'central' }, t.label));
  }
  svg.append(line('rs-zero', x0, y0, x0, y1));
  svg.append(text('rs-axis', x1, WAVE_H - 4, 'end', '時刻'));
  svg.append(text('rs-axis', 4, y0 - 10, 'start', '出力'));
  const taken: Box[] = [{ x0: 4, y0: 0, x1: 4 + textWidth('出力'), y1: y0 - 8 }];

  // 入力の高さ(ステップ)と印の破線(線より先に)
  if (fig.input === 'step' && lo <= 1 && 1 <= hi) svg.append(line('rs-input', x0, py(1), x1, py(1)));
  const marks = fig.marks ?? [];
  for (const m of marks) svg.append(line('rs-mark', px(m.t), y0, px(m.t), y1));

  // 曲線と、測った点(範囲の外は枠で切る)
  const segments = data.curves.map((ys) => plotSegments(data.ts, ys.map((v) => (Number.isFinite(v) ? v : null)), { px, py }));
  const clipId = `rs-clip-${++clipCount}`;
  svg.append(s('clipPath', { id: clipId }, s('rect', { x: x0 - DOT_R, y: y0 - DOT_R, width: x1 - x0 + 2 * DOT_R, height: y1 - y0 + 2 * DOT_R })));
  const group = s('g', { 'clip-path': `url(#${clipId})` });
  segments.forEach((seg, i) => group.append(s('path', { class: `rs-line c${i}`, d: pathOf(seg) })));
  const points = fig.points ?? [];
  const dots = points.map((q) => ({ x: px(q.t), y: py(q.y) }));
  points.forEach((q, i) => group.append(s('circle', { class: `rs-dot c${q.curve ?? 0}`, cx: dots[i]!.x, cy: dots[i]!.y, r: DOT_R })));
  svg.append(group);

  // 印と点の札(点の札は、点が範囲の中のときだけ)
  const input: (MarkInput & { cls: string })[] = [
    ...marks.map((m) => ({ t: m.t, text: m.text, cls: 'rs-mark-text' })),
    ...points.flatMap((q) => (q.text !== undefined && q.y >= lo && q.y <= hi ? [{ t: q.t, v: q.y, text: q.text, cls: `rs-point-text c${q.curve ?? 0}` }] : [])),
  ];
  const placed = placeMarkTexts(input, { px, py }, plot, WAVE_W, WAVE_FONT, [...segments.flat(), ...dots.map(dotPoints)], taken);
  input.forEach((m, i) => {
    const p = placed[i]!;
    svg.append(text(m.cls, p.x, p.y, p.anchor, m.text));
  });
  return svg;
}

/** label のある曲線の、線の見本と名前(見た目は波形の図の凡例と同じ) */
function legendEl(fig: ResponseFigure): HTMLElement | null {
  const items = fig.curves.flatMap((c, i) =>
    c.label !== undefined ? [h('li', {}, h('span', { class: `wave-sample c${i}`, 'aria-hidden': 'true' }), c.label)] : [],
  );
  return items.length > 0 ? h('ul', { class: 'wave-legend' }, ...items) : null;
}

export function responseFigureEl(fig: ResponseFigure): HTMLElement {
  return h(
    'figure',
    { class: 'learn-figure learn-response' },
    responseSvg(fig),
    legendEl(fig),
    figCaption(fig.caption),
  );
}
