// 回路記号の図(`symbol`。T181)。盤と同じ記号(symbolShapes)を、名前つきのタイルに並べる。
import type { SymbolFigure, SymbolItem } from '../learn/types';
import { symbolShapes, SYMBOL_LETTER } from './board/symbols';
import { s } from './board/svg';
import { h } from './dom';
import { pinLabels, symbolFont, symbolScale, tileBox } from './learnSymbolLayout';

type Shapes = SVGElement[];

/** 接地記号(renderRail と同じ形。端子は上の線の先) */
function groundShapes(): Shapes {
  const line = (x1: number, y1: number, x2: number, y2: number): SVGElement => s('line', { x1, y1, x2, y2 });
  return [line(0, -14, 0, 8), line(-10, 8, 10, 8), line(-6, 13, 6, 13), line(-2, 18, 2, 18)];
}

/** 四角の記号(このゲームでは使わない書き方) */
function altShapes(alt: NonNullable<SymbolItem['alt']>): Shapes {
  const line = (x1: number, y1: number, x2: number, y2: number): SVGElement => s('line', { x1, y1, x2, y2 });
  if (alt === 'resistor-box') return [line(0, 0, 16, 0), s('rect', { x: 16, y: -10, width: 48, height: 20 }), line(64, 0, 80, 0)];
  const not = alt === 'gate-not-box';
  const y = not ? [0] : [-40, 40];
  const mark = { 'gate-and-box': '&', 'gate-or-box': '≥1', 'gate-not-box': '1', 'gate-xor-box': '=1' }[alt];
  return [
    ...y.map((v) => line(0, v, 24, v)),
    s('rect', { x: 24, y: -44, width: 72, height: 88 }),
    ...(not ? [s('circle', { cx: 101, cy: 0, r: 5 })] : []),
    line(not ? 106 : 96, 0, 120, 0),
    s('text', { x: 60, y: 7, class: 'sym-mark', 'text-anchor': 'middle' }, mark),
  ];
}

function itemShapes(item: SymbolItem): Shapes {
  if (item.ground) return groundShapes();
  if (item.alt) return altShapes(item.alt);
  const type = item.part!;
  const params = type === 'acSource' ? { amplitude: 1, hz: 1, wave: item.wave ?? 'sine' } : undefined;
  const shapes = symbolShapes(type, params, 0, item.closed ? { closed: true } : undefined);
  // 電池の端子の名前は、盤の + と同じ大きさの − を短い線の上に足す(+ は symbolShapes にある)
  if (type === 'battery' && item.pins) shapes.push(s('path', { d: 'M54 -12 h8', class: 'thin' }));
  const letter = SYMBOL_LETTER[type];
  if (letter) shapes.push(s('text', { x: 40, y: 7, class: 'sym-letter', 'text-anchor': 'middle' }, letter));
  return shapes;
}

/** 1 つのタイル(記号の svg + 名前)。count は図の記号の数(大きさを決める) */
function tileEl(item: SymbolItem, count: number): HTMLElement {
  const k = symbolScale(count);
  const font = symbolFont(count);
  const box = tileBox(item, font);
  const w = box.x1 - box.x0;
  const pins = item.pins && item.part ? pinLabels(item.part, font) : [];
  const svg = s(
    'svg',
    {
      class: 'learn-symbol-svg',
      viewBox: `${box.x0} ${box.y0} ${w} ${box.y1 - box.y0}`,
      role: 'img',
      'aria-label': item.label,
      style: `width:${(w * k).toFixed(1)}px`,
    },
    s('g', { class: 'part' }, ...itemShapes(item)),
    ...pins.map((p) => s('text', { x: p.x, y: p.y, class: 'sym-pin', 'text-anchor': p.anchor, style: `font-size:${font}px` }, p.text)),
  );
  return h('div', { class: 'learn-symbol-tile' }, svg, h('div', { class: 'learn-symbol-name' }, item.label));
}

/** `figure.learn-figure.learn-symbol-fig`。記号のタイルを横に並べ(入りきらなければ折り返す)、下に `figcaption`。 */
export function symbolFigureEl(fig: SymbolFigure): HTMLElement {
  return h(
    'figure',
    { class: 'learn-figure learn-symbol-fig' },
    h('div', { class: 'learn-symbol-row' }, ...fig.items.map((it) => tileEl(it, fig.items.length))),
    fig.caption ? h('figcaption', { class: 'learn-figure-caption' }, fig.caption) : null,
  );
}
