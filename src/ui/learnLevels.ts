// 単元の高さの図(T148)。配置は src/learn/levels.ts。
import { LINE_H, levelsLabel, levelsLayout } from '../learn/levels';
import type { LevelsFigure } from '../learn/types';
import { potentialColor } from './board/potentialLayer';
import { s } from './board/svg';
import { h } from './dom';

const ARROW = { down: '↓', up: '↑', flat: '' } as const;

/** 高さの図を、描いた大きさ(viewBox の幅)の何倍まで広げてよいか。 */
const MAX_ZOOM = 1.3;

export function levelsFigureEl(fig: LevelsFigure): HTMLElement {
  const l = levelsLayout(fig);
  const svg = s('svg', { class: 'levels-svg', viewBox: `0 0 ${l.width} ${l.height}`, role: 'img', 'aria-label': levelsLabel(fig) });
  // PC 幅で文字が大きくなりすぎないよう、図の大きさに上限を付ける(描いた大きさの 1.3 倍まで)
  svg.style.maxWidth = `${Math.round(l.width * MAX_ZOOM)}px`;
  const text = (cls: string, x: number, y: number, size: number, content: string, anchor = 'middle'): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': size, 'text-anchor': anchor }, content);

  // 床
  svg.append(s('line', { class: 'lv-floor', x1: 8, y1: l.floorY, x2: l.width - 8, y2: l.floorY }));
  svg.append(text('lv-floor-text', 12, l.height - 3, 12, 'GND 0 V', 'start'));

  // 隣の段の間(段より先に描き、文字は最後に重ねる)
  for (const k of l.links) {
    svg.append(s('path', { class: 'lv-link', d: `M${k.fromX} ${k.y1} H${k.x} V${k.y2} H${k.toX}` }));
  }
  for (const st of l.steps) {
    const color = potentialColor(st.fraction);
    svg.append(s('line', { class: 'lv-tread', x1: st.x0, y1: st.y, x2: st.x1, y2: st.y, stroke: color }));
    svg.append(text(st.hidden ? 'lv-value lv-unknown' : 'lv-value', st.cx, st.y - 9, 15, st.value));
    svg.append(text('lv-label', st.cx, st.labelY, 13, st.label));
  }
  for (const k of l.links) {
    if (k.lines.length === 0) continue;
    const top = k.textY - ((k.lines.length - 1) * LINE_H) / 2 + 4;
    const t = s('text', { class: 'lv-step', x: k.textX, 'font-size': 12, 'text-anchor': k.anchor });
    k.lines.forEach((line, i) => t.append(s('tspan', { x: k.textX, y: top + i * LINE_H }, i === 0 && ARROW[k.arrow] ? `${ARROW[k.arrow]} ${line}` : line)));
    svg.append(t);
  }
  return h('figure', { class: 'learn-figure learn-levels' }, svg, fig.caption ? h('figcaption', { class: 'learn-figure-caption' }, fig.caption) : null);
}
