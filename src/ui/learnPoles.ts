// 単元の極・零点の図(T329): PolesFigure を svg にする。配置は learn/poles.ts。
import { POLES_FONT, POLES_MARK, POLES_SIZE, polesLabel, polesLayout } from '../learn/poles';
import type { PolesLayout, PolesMark, PolesText } from '../learn/poles';
import type { PolesFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';

const OUT_LONG = 9; // 範囲の外の三角の長さ
const OUT_HALF = 5;
const num = (v: number): string => String(Math.round(v * 10) / 10);

let clipCount = 0; // clipPath の id は画面の中で重ならないようにする

const textEl = (cls: string, t: PolesText): SVGTextElement =>
  s('text', { class: cls, x: num(t.x), y: num(t.y), 'font-size': POLES_FONT, 'text-anchor': t.anchor }, t.text);

const line = (cls: string, x1: number, y1: number, x2: number, y2: number): SVGLineElement =>
  s('line', { class: cls, x1: num(x1), y1: num(y1), x2: num(x2), y2: num(y2) });

/** 極は ×、零点は ○、範囲の外は枠の端から外を向く三角 */
function markEl(m: PolesMark): SVGElement {
  const { x, y, out } = m;
  const r = POLES_MARK;
  if (out) {
    const bx = x - out.x * OUT_LONG;
    const by = y - out.y * OUT_LONG;
    const d = `M${num(x)} ${num(y)}L${num(bx - out.y * OUT_HALF)} ${num(by + out.x * OUT_HALF)}L${num(bx + out.y * OUT_HALF)} ${num(by - out.x * OUT_HALF)}Z`;
    return s('path', { class: `po-out c${m.system}`, d });
  }
  if (m.kind === 'zero') return s('circle', { class: `po-zero c${m.system}`, cx: num(x), cy: num(y), r });
  const d = `M${num(x - r)} ${num(y - r)}L${num(x + r)} ${num(y + r)}M${num(x + r)} ${num(y - r)}L${num(x - r)} ${num(y + r)}`;
  return s('path', { class: `po-pole c${m.system}`, d });
}

function drawFrame(svg: SVGSVGElement, lay: PolesLayout): void {
  const { x0, y0, x1, y1 } = lay.plot;
  if (lay.stable !== null) svg.append(s('rect', { class: 'po-stable', x: x0, y: y0, width: num(lay.stable - x0), height: y1 - y0 }));
  for (const t of lay.xTicks) svg.append(line('po-grid', t.pos, y0, t.pos, y1));
  for (const t of lay.yTicks) svg.append(line('po-grid', x0, t.pos, x1, t.pos));
  if (lay.axisY !== null) svg.append(line('po-axis', x0, lay.axisY, x1, lay.axisY));
  if (lay.axisX !== null) svg.append(line('po-axis jw', lay.axisX, y0, lay.axisX, y1));
  svg.append(s('rect', { class: 'po-frame', x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));

  const tick = (x: number, y: number, anchor: string, label: string): SVGTextElement =>
    s('text', { class: 'po-tick', x: num(x), y: num(y), 'font-size': POLES_FONT, 'text-anchor': anchor }, label);
  for (const t of lay.xTicks) if (t.label) svg.append(tick(t.pos, y1 + 15, 'middle', t.label));
  for (const t of lay.yTicks) if (t.label) svg.append(tick(x0 - 5, t.pos + POLES_FONT * 0.36, 'end', t.label));
  svg.append(s('text', { class: 'po-axis-name', x: 4, y: 14, 'font-size': POLES_FONT }, 'jω(虚部)'));
  svg.append(s('text', { class: 'po-axis-name', x: x1, y: POLES_SIZE - 4, 'font-size': POLES_FONT, 'text-anchor': 'end' }, 'σ(実部)'));
}

function polesSvg(fig: PolesFigure): SVGSVGElement {
  const lay = polesLayout(fig);
  const svg = s('svg', { class: 'poles-svg', viewBox: `0 0 ${POLES_SIZE} ${POLES_SIZE}`, role: 'img', 'aria-label': polesLabel(fig) });
  drawFrame(svg, lay);
  const c = lay.circle;
  if (c) {
    const { x0, y0, x1, y1 } = lay.plot;
    const id = `po-clip-${++clipCount}`;
    svg.append(s('clipPath', { id }, s('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0 })));
    svg.append(s('g', { 'clip-path': `url(#${id})` }, s('ellipse', { class: 'po-circle', cx: num(c.cx), cy: num(c.cy), rx: num(c.rx), ry: num(c.ry) })));
  }
  if (lay.stableText) svg.append(textEl('po-stable-text', lay.stableText));
  for (const m of lay.marks) svg.append(markEl(m));
  for (const m of lay.marks) if (m.countText) svg.append(textEl(`po-count c${m.system}`, m.countText));
  if (c?.label) svg.append(textEl('po-circle-text', c.label));
  for (const v of lay.values) svg.append(textEl(`po-value c${v.system}`, v));
  return svg;
}

/** label のある系の、印の色の見本と名前 */
function legendEl(fig: PolesFigure): HTMLElement | null {
  const items = fig.systems.flatMap((sys, i) =>
    sys.label !== undefined ? [h('li', {}, h('span', { class: `poles-sample c${i}`, 'aria-hidden': 'true' }, '×'), sys.label)] : [],
  );
  return items.length > 0 ? h('ul', { class: 'wave-legend' }, ...items) : null;
}

export function polesFigureEl(fig: PolesFigure): HTMLElement {
  return h('figure', { class: 'learn-figure learn-poles' }, polesSvg(fig), legendEl(fig), figCaption(fig.caption));
}
