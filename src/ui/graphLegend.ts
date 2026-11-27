import { s } from './board/svg';

/** 凡例の 1 項目(小さな見本線 + 文字)。width は文字の幅の目安、short は狭いときの短い表記。 */
export interface LegendItem {
  sample: (x: number) => SVGElement;
  text: string;
  width: number;
  short: string;
  shortWidth: number;
}

export const LEGEND_Y = 8;

/** 凡例の見本の線(クラスは g-out・g-live など。実験室は測定点ごとに `probe-N` も付ける)。 */
export const legendLine = (cls: string) => (x: number): SVGElement => s('line', { class: cls, x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y });

/** 実験室の凡例の、測定点 1 つぶんの項目(線の色と線種は p 本目のもの。T90)。 */
export function probeLegendItem(p: number, label: string): LegendItem {
  const width = 8 * label.length + 4;
  return { sample: legendLine(`g-out probe-${p}`), text: label, width, short: label, shortWidth: width };
}

/**
 * 凡例を svg の左上に足す。右端の予約(拡大のトグル)に届くなら短い表記にする。
 * left は凡例の左端(画面の x。軸の左端より左にはならない)。
 */
export function appendLegend(svg: SVGSVGElement, items: readonly LegendItem[], x0: number, width: number, left: number, reserve: number): void {
  const legendX = Math.max(x0, left);
  const fullEnd = items.reduce((x, it) => x + 22 + it.width, legendX);
  const compact = fullEnd > width - reserve;
  const legend = s('g', { class: 'g-legend' });
  let lx = legendX;
  for (const it of items) {
    legend.append(it.sample(lx), s('text', { x: lx + 22, y: LEGEND_Y, 'dominant-baseline': 'central' }, compact ? it.short : it.text));
    lx += 22 + (compact ? it.shortWidth : it.width);
  }
  svg.append(legend);
}
