// 単元のフェーザ図(T323): PhasorFigure を svg にする。配置は learn/phasor.ts。
import { PHASOR_AXIS_FONT, PHASOR_FONT, PHASOR_SIZE, SUB_SCALE, phasorLabel, phasorLayout, splitSubscript } from '../learn/phasor';
import type { PhasorArrowLayout, PhasorText } from '../learn/phasor';
import type { PhasorFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';

const HEAD = 9; // 矢印の先の長さ
const HEAD_HALF = 4.5;
const num = (v: number): string => String(Math.round(v * 10) / 10);

/** 先の三角(向きは (x0, y0) → (x1, y1)) */
function head(cls: string, x0: number, y0: number, x1: number, y1: number, size = 1): { path: SVGPathElement; base: { x: number; y: number } } {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / len;
  const uy = (y1 - y0) / len;
  const long = Math.min(HEAD * size, len);
  const half = HEAD_HALF * size;
  const base = { x: x1 - ux * long, y: y1 - uy * long };
  const d = `M${num(x1)} ${num(y1)}L${num(base.x - uy * half)} ${num(base.y + ux * half)}L${num(base.x + uy * half)} ${num(base.y - ux * half)}Z`;
  return { path: s('path', { class: cls, d }), base };
}

function textEl(cls: string, t: PhasorText, font = PHASOR_FONT): SVGTextElement {
  const [base, sub] = splitSubscript(t.text);
  const el = s('text', { class: cls, x: num(t.x), y: num(t.y), 'font-size': font, 'text-anchor': t.anchor }, base);
  if (sub) el.append(s('tspan', { 'font-size': PHASOR_FONT * SUB_SCALE, dy: PHASOR_FONT * 0.22 }, sub));
  return el;
}

/** 点つきの札: 最初の字だけを点の真下に中央そろえで置き、残りをその右に続ける(字の幅の見積もりがずれても点が字の中央に来る。ゲート 71) */
function dotLabelEls(cls: string, t: PhasorText, dot: { x: number }): SVGTextElement[] {
  const [base, sub] = splitSubscript(t.text);
  const [first = '', ...rest] = [...base];
  const head = s('text', { class: cls, x: num(dot.x), y: num(t.y), 'font-size': PHASOR_FONT, 'text-anchor': 'middle' }, first);
  const tail = rest.join('') + (sub ? `_${sub}` : '');
  if (!tail) return [head];
  return [head, textEl(cls, { ...t, x: t.box.x0 + 2 * (dot.x - t.box.x0), anchor: 'start', text: tail })];
}

function arrowEls(a: PhasorArrowLayout, color: string, dash: boolean): SVGElement[] {
  const tip = head(`ph-head ${color}`, a.x0, a.y0, a.x1, a.y1);
  const line = s('line', { class: `ph-arrow ${color}${dash ? ' dash' : ''}`, x1: num(a.x0), y1: num(a.y0), x2: num(tip.base.x), y2: num(tip.base.y) });
  return [line, tip.path];
}

export function phasorFigureEl(fig: PhasorFigure): HTMLElement {
  const lay = phasorLayout(fig);
  const { origin: o, axisEnds: e } = lay;
  const svg = s('svg', { class: 'phasor-svg', viewBox: `0 0 ${PHASOR_SIZE} ${PHASOR_SIZE}`, role: 'img', 'aria-label': phasorLabel(fig) });
  const line = (cls: string, x1: number, y1: number, x2: number, y2: number): SVGLineElement =>
    s('line', { class: cls, x1: num(x1), y1: num(y1), x2: num(x2), y2: num(y2) });

  svg.append(line('ph-axis', e.re0, o.y, e.re1, o.y), head('ph-axis-head', e.re0, o.y, e.re1, o.y, 0.8).path);
  svg.append(line('ph-axis', o.x, e.im0, o.x, e.im1), head('ph-axis-head', o.x, e.im0, o.x, e.im1, 0.8).path);
  if (lay.circle !== null) svg.append(s('circle', { class: 'ph-circle', cx: num(o.x), cy: num(o.y), r: num(lay.circle) }));
  for (const t of lay.ticks) {
    svg.append(t.axis === 're' ? line('ph-tick', t.x, t.y - 3.5, t.x, t.y + 3.5) : line('ph-tick', t.x - 3.5, t.y, t.x + 3.5, t.y));
  }
  fig.arrows.forEach((arrow, i) => {
    const a = lay.arrows[i]!;
    if (arrow.proj) svg.append(line(`ph-proj c${i}`, a.x1, a.y1, a.x1, o.y), line(`ph-proj c${i}`, a.x1, a.y1, o.x, a.y1));
  });
  for (const a of lay.arcs) svg.append(s('path', { class: 'ph-arc', d: a.d }));
  lay.arrows.forEach((a, i) => svg.append(...arrowEls(a, `c${i}`, fig.arrows[i]!.dash === true)));

  for (const name of [lay.axisNames.re, lay.axisNames.im]) svg.append(textEl('ph-axis-name', name, PHASOR_AXIS_FONT));
  for (const a of lay.arcs) if (a.label) svg.append(textEl('ph-arc-text', a.label));
  lay.arrows.forEach((a, i) => {
    svg.append(...(a.dot ? dotLabelEls(`ph-label c${i}`, a.label, a.dot) : [textEl(`ph-label c${i}`, a.label)]));
    if (a.dot) svg.append(s('circle', { class: `ph-dot c${i}`, cx: num(a.dot.x), cy: num(a.dot.y), r: 1.8 }));
  });

  return h('figure', { class: 'learn-figure learn-phasor' }, svg, figCaption(fig.caption));
}
