import { s } from './board/svg';

let clipSeq = 0;

/**
 * データの線・帯を入れる `<g>` を作って svg に足す。描画領域(枠)の clipPath で切るので、電圧を拡大してもはみ出さない。
 * clipPath の id は呼ぶたびに変える(結果シートなど、同じページに複数のグラフがあっても重ならない)。
 */
export function appendDataLayer(svg: SVGSVGElement, box: { x0: number; x1: number; y0: number; y1: number }): SVGGElement {
  const id = `graph-clip-${++clipSeq}`;
  const clip = s('clipPath', { id }, s('rect', { x: box.x0, y: box.y1, width: box.x1 - box.x0, height: box.y0 - box.y1 }));
  const g = s('g', { class: 'g-data', 'clip-path': `url(#${id})` });
  svg.append(clip, g);
  return g as SVGGElement;
}
