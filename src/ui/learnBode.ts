// 単元の周波数特性の図(T324): BodeFigure を svg にする。見た目は関数のグラフ(learnPlot.ts)に合わせる。
import { bodeData } from '../learn/bode';
import type { BodeData, FreqTick } from '../learn/bode';
import type { Tick } from '../learn/plot';
import type { BodeFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { plotSegments } from './learnPlot';
import { WAVE_FONT, WAVE_H, WAVE_W, placeMarkTexts, plotFor, textWidth } from './learnWavePlace';
import type { Box, MarkInput } from './learnWavePlace';

const PHASE_H = 140; // 位相のグラフを足したときに増える高さ
const PHASE_Y0 = 186;
const PHASE_Y1 = 298;
const DOT_R = 3.5;

type Point = { x: number; y: number };
type Anchor = 'start' | 'middle' | 'end';

const tickAnchor = (x: number, plot: Box): Anchor => (x < plot.x0 + 8 ? 'start' : x > plot.x1 - 8 ? 'end' : 'middle');

/** 書く横の札。10 のべきを先に置き、残りは 2・5・3… 倍の順に、重ならないものだけ足す */
export function bodeFreqLabels(ticks: readonly FreqTick[], px: (f: number) => number, plot: Box): FreqTick[] {
  const rank = (t: FreqTick): number => (t.major ? 0 : [1, 2, 5, 3, 4, 7, 6, 8, 9].indexOf(Number(t.label[0])));
  const span = (t: FreqTick): [number, number] => {
    const x = px(t.value);
    const w = textWidth(t.label);
    const anchor = tickAnchor(x, plot);
    const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    return [left, left + w];
  };
  const kept: FreqTick[] = [];
  for (const t of ticks.filter((t) => t.label !== '').sort((a, b) => rank(a) - rank(b) || a.value - b.value)) {
    const [l, r] = span(t);
    if (kept.every((k) => l - span(k)[1] >= 4 || span(k)[0] - r >= 4)) kept.push(t);
  }
  return kept.sort((a, b) => a.value - b.value);
}

/** 折れ線の点の間を 2 px ごとに埋める(札が急な線を避けられるように) */
function densify(segment: readonly Point[]): Point[] {
  return segment.flatMap((p, i) => {
    const q = segment[i + 1];
    if (!q) return [p];
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2));
    return Array.from({ length: n }, (_, k) => ({ x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n }));
  });
}

/** 丸の中と縁の点(札が丸を避けるように) */
const dotPoints = (c: Point): Point[] =>
  [-DOT_R, 0, DOT_R].flatMap((dx) => [-DOT_R, 0, DOT_R].map((dy) => ({ x: c.x + dx, y: c.y + dy })));

const num = (v: number): string => String(Math.round(v * 10) / 10);
const pathOf = (segments: readonly Point[][]): string =>
  segments.map((seg) => seg.map((p, k) => `${k === 0 ? 'M' : 'L'}${num(p.x)} ${num(p.y)}`).join('')).join('');

function ariaLabel(fig: BodeFigure): string {
  const names = fig.curves.flatMap((c) => (c.label !== undefined ? [c.label] : []));
  const head = names.length > 0 ? `周波数特性: ${names.join('、')}` : '周波数特性';
  const texts = [...(fig.marks ?? []), ...(fig.points ?? [])].flatMap((m) => (m.text !== undefined ? [m.text] : []));
  return [head, ...texts].join('、');
}

let clipCount = 0; // clipPath の id は画面の中で重ならないようにする

interface Panel {
  plot: Box;
  px(f: number): number;
  py(v: number): number;
  lines: Point[][][]; // 曲線ごとの折れ線
}

function panel(plot: Box, fig: BodeFigure, data: BodeData, range: [number, number], values: readonly number[][]): Panel {
  const [lo, hi] = range;
  const span = Math.log(fig.fMax / fig.fMin);
  const px = (f: number): number => plot.x0 + (Math.log(f / fig.fMin) / span) * (plot.x1 - plot.x0);
  const py = (v: number): number => plot.y1 - ((v - lo) / (hi - lo)) * (plot.y1 - plot.y0);
  // 大きさ 0 の dB(−∞)は枠の下へ出す。NaN は線を切る
  const clamp = (v: number): number | null => (v === -Infinity ? lo - (hi - lo) : Number.isFinite(v) ? v : null);
  return { plot, px, py, lines: values.map((ys) => plotSegments(data.fs, ys.map(clamp), { px, py })) };
}

/** 格子・目盛りの札・線を描いて、曲線を入れる(枠で切る)グループを返す */
function drawPanel(svg: SVGSVGElement, p: Panel, fTicks: readonly FreqTick[], ticks: readonly Tick[]): SVGGElement {
  const { x0, y0, x1, y1 } = p.plot;
  const line = (cls: string, ax: number, ay: number, bx: number, by: number): SVGLineElement =>
    s('line', { class: cls, x1: ax, y1: ay, x2: bx, y2: by });
  for (const t of fTicks) svg.append(line(t.major ? 'bd-grid major' : 'bd-grid minor', p.px(t.value), y0, p.px(t.value), y1));
  for (const t of ticks) {
    const y = p.py(t.value);
    svg.append(line(t.value === 0 ? 'bd-zero' : 'bd-grid', x0, y, x1, y));
    svg.append(s('text', { class: 'bd-tick', x: x0 - 5, y, 'font-size': WAVE_FONT, 'text-anchor': 'end', 'dominant-baseline': 'central' }, t.label));
  }
  svg.append(s('rect', { class: 'bd-frame', x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
  const clipId = `bd-clip-${++clipCount}`;
  svg.append(s('clipPath', { id: clipId }, s('rect', { x: x0 - 1.5, y: y0 - 1.5, width: x1 - x0 + 3, height: y1 - y0 + 3 })));
  const group = s('g', { 'clip-path': `url(#${clipId})` });
  p.lines.forEach((segments, i) => group.append(s('path', { class: `bd-line c${i}`, d: pathOf(segments) })));
  return group;
}

function bodeSvg(fig: BodeFigure): SVGSVGElement {
  const data = bodeData(fig);
  const height = fig.phase ? WAVE_H + PHASE_H : WAVE_H;
  const svg = s('svg', { class: 'bode-svg', viewBox: `0 0 ${WAVE_W} ${height}`, role: 'img', 'aria-label': ariaLabel(fig) });
  const text = (cls: string, x: number, y: number, anchor: Anchor, content: string): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': WAVE_FONT, 'text-anchor': anchor }, content);

  // 上下の枠は左端をそろえる
  const labels = [...data.gainTicks, ...(fig.phase ? data.phaseTicks : [])].map((t) => t.label);
  const box = plotFor(labels);
  const gain = panel(box, fig, data, data.gainRange, data.curves.map((c) => c.gain));
  const phase = fig.phase ? panel({ ...box, y0: PHASE_Y0, y1: PHASE_Y1 }, fig, data, data.phaseRange, data.curves.map((c) => c.phase)) : null;
  const panels = phase ? [gain, phase] : [gain];

  const gainName = (fig.gain ?? 'db') === 'db' ? '大きさ' : '大きさ(倍)';
  svg.append(text('bd-axis', 4, box.y0 - 10, 'start', gainName));
  const taken: Box[] = [{ x0: 4, y0: 0, x1: 4 + textWidth(gainName), y1: box.y0 - 8 }];
  if (phase) svg.append(text('bd-axis', 4, PHASE_Y0 - 7, 'start', '位相'));

  const gainGroup = drawPanel(svg, gain, data.fTicks, data.gainTicks);
  const phaseGroup = phase ? drawPanel(svg, phase, data.fTicks, data.phaseTicks) : null;
  const bottom = panels[panels.length - 1]!.plot.y1;
  for (const t of bodeFreqLabels(data.fTicks, gain.px, box)) {
    const x = gain.px(t.value);
    svg.append(text('bd-tick', x, bottom + 15, tickAnchor(x, box), t.label));
  }
  svg.append(text('bd-axis', box.x1, height - 4, 'end', '周波数 [Hz]'));

  // 印の破線(線より先に)
  const marks = fig.marks ?? [];
  for (const p of panels) {
    for (const m of marks) svg.append(s('line', { class: 'bd-mark', x1: p.px(m.f), y1: p.plot.y0, x2: p.px(m.f), y2: p.plot.y1 }));
  }
  svg.append(gainGroup);
  if (phaseGroup) svg.append(phaseGroup);

  // 測った点(範囲の外は枠で切る)
  const points = fig.points ?? [];
  const dots = points.map((q) => ({ x: gain.px(q.f), y: gain.py(q.gain) }));
  points.forEach((q, i) => gainGroup.append(s('circle', { class: `bd-dot c${q.curve ?? 0}`, cx: dots[i]!.x, cy: dots[i]!.y, r: DOT_R })));

  // 印と点の札(点の札は、点が範囲の中のときだけ)
  const [lo, hi] = data.gainRange;
  const input: (MarkInput & { cls: string })[] = [
    ...marks.map((m) => ({ t: m.f, text: m.text, cls: 'bd-mark-text' })),
    ...points.flatMap((q) =>
      q.text !== undefined && q.gain >= lo && q.gain <= hi ? [{ t: q.f, v: q.gain, text: q.text, cls: `bd-point-text c${q.curve ?? 0}` }] : [],
    ),
  ];
  const avoid = [...gain.lines.flat().map(densify), ...dots.map(dotPoints)];
  const placed = placeMarkTexts(input, gain, gain.plot, WAVE_W, WAVE_FONT, avoid, taken);
  input.forEach((m, i) => {
    const p = placed[i]!;
    svg.append(text(m.cls, p.x, p.y, p.anchor, m.text));
  });
  return svg;
}

/** label のある曲線の、線の見本と名前(見た目は波形の図の凡例と同じ) */
function legendEl(fig: BodeFigure): HTMLElement | null {
  const items = fig.curves.flatMap((c, i) =>
    c.label !== undefined ? [h('li', {}, h('span', { class: `wave-sample c${i}`, 'aria-hidden': 'true' }), c.label)] : [],
  );
  return items.length > 0 ? h('ul', { class: 'wave-legend' }, ...items) : null;
}

export function bodeFigureEl(fig: BodeFigure): HTMLElement {
  return h(
    'figure',
    { class: 'learn-figure learn-bode' },
    bodeSvg(fig),
    legendEl(fig),
    fig.caption ? h('figcaption', { class: 'learn-figure-caption' }, fig.caption) : null,
  );
}
