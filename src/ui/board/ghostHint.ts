import type { BoardState } from '../../board/model';
import { CELL } from './geometry';
import { symbolShapes } from './symbols';
import { s } from './svg';

export const GHOST_LAYER_CLASS = 'ghost-hint-layer';

/**
 * 想定解の部品と配線を、盤の svg に薄く重ねる(T64。「置き場所」のヒント)。
 * 部品は破線の枠と薄い記号だけ(値の文字・鍵は描かない)、配線は薄い破線。
 * 層は格子の直後に入れるので、配線・部品・端子より下になる。操作は通す(pointer-events: none)。
 * 前の層があれば置き換える。`renderBoard` は svg の中身を作り直すので、描き直すたびに呼ぶ。
 */
export function renderGhostHint(svg: SVGSVGElement, reference: BoardState): void {
  svg.querySelector(`.${GHOST_LAYER_CLASS}`)?.remove();
  const wires = reference.wires.map((w) =>
    s('line', { x1: w.from.x * CELL, y1: w.from.y * CELL, x2: w.to.x * CELL, y2: w.to.y * CELL, class: 'ghost-wire' }),
  );
  const parts = reference.parts.map((p) =>
    s(
      'g',
      { class: 'ghost-part', transform: `translate(${p.x * CELL} ${p.y * CELL}) rotate(${p.rot})`, 'data-ghost': p.id },
      s('rect', { x: -8, y: -22, width: 96, height: 44, rx: 8, class: 'ghost-frame' }),
      ...symbolShapes(p.type, p.params, p.rot),
    ),
  );
  const layer = s('g', { class: GHOST_LAYER_CLASS }, ...wires, ...parts);
  const grid = svg.firstElementChild;
  if (grid) grid.after(layer);
  else svg.append(layer);
}

/** 層を消す。 */
export function clearGhostHint(svg: SVGSVGElement): void {
  svg.querySelector(`.${GHOST_LAYER_CLASS}`)?.remove();
}
