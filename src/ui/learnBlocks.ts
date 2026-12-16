// 単元のブロック線図(ゲート 71): BlocksFigure を svg にする。配置は learn/blocks.ts。
import { BLOCK_FONT, BLOCK_SMALL, blocksLabel, blocksLayout } from '../learn/blocks';
import type { BlocksFigure } from '../learn/types';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';

const HEAD = 8;
const HALF = 4;
const n = (v: number): string => String(Math.round(v * 10) / 10);

/** `figure.learn-figure.learn-blocks` > `svg.blocks-svg`。 */
export function blocksFigureEl(fig: BlocksFigure): HTMLElement {
  const lay = blocksLayout(fig);
  const svg = s('svg', { class: 'blocks-svg', viewBox: `0 0 ${n(lay.width)} ${n(lay.height)}`, role: 'img', 'aria-label': blocksLabel(fig) });
  svg.style.setProperty('--blocks-w', `${n(lay.width)}px`);
  for (const a of lay.arrows) {
    svg.append(s('line', { class: 'bl-arrow', x1: n(a.x1), y1: n(a.y), x2: n(a.x2 - HEAD), y2: n(a.y) }));
    svg.append(s('path', { class: 'bl-head', d: `M${n(a.x2)} ${n(a.y)}L${n(a.x2 - HEAD)} ${n(a.y - HALF)}L${n(a.x2 - HEAD)} ${n(a.y + HALF)}Z` }));
    if (a.label) svg.append(s('text', { class: 'bl-signal', x: n((a.x1 + a.x2) / 2), y: n(a.y - 8), 'font-size': BLOCK_SMALL, 'text-anchor': 'middle' }, a.label));
  }
  for (const b of lay.boxes) {
    if (b.input) {
      const x = b.x + b.w / 2;
      svg.append(s('line', { class: 'bl-arrow', x1: n(x), y1: n(b.y - 20), x2: n(x), y2: n(b.y - HEAD) }));
      svg.append(s('path', { class: 'bl-head', d: `M${n(x)} ${n(b.y)}L${n(x - HALF)} ${n(b.y - HEAD)}L${n(x + HALF)} ${n(b.y - HEAD)}Z` }));
      svg.append(s('text', { class: 'bl-signal', x: n(x), y: n(b.y - 26), 'font-size': BLOCK_SMALL, 'text-anchor': 'middle' }, b.input));
    }
    svg.append(s('rect', { class: 'bl-box', x: n(b.x), y: n(b.y), width: n(b.w), height: n(b.h), rx: 4 }));
    svg.append(s('text', { class: 'bl-label', x: n(b.x + b.w / 2), y: n(b.y + b.h / 2), 'font-size': BLOCK_FONT, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, b.label));
    if (b.sub) svg.append(s('text', { class: 'bl-sub', x: n(b.x + b.w / 2), y: n(b.y + b.h + 16), 'font-size': BLOCK_SMALL, 'text-anchor': 'middle' }, b.sub));
  }
  return h('figure', { class: 'learn-figure learn-blocks' }, svg, figCaption(fig.caption));
}
