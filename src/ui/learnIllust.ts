// 単元の挿し絵(T148)。src/learn/illust/*.svg は同梱のファイルなので innerHTML で入れる。
import { illustSvg } from '../learn/illust';
import type { IllustFigure } from '../learn/types';
import { h } from './dom';

export function illustFigureEl(fig: IllustFigure): HTMLElement {
  const box = h('div', { class: 'learn-illust-art' });
  box.innerHTML = illustSvg(fig.name);
  const svg = box.querySelector('svg');
  if (svg) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', fig.alt);
  }
  return h('figure', { class: 'learn-figure learn-illust' }, box, fig.caption ? h('figcaption', { class: 'learn-figure-caption' }, fig.caption) : null);
}
