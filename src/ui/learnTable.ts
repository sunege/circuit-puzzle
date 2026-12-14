// 表(真理値表など。T172)。ブロックにも図にも置ける。
import type { TableData } from '../learn/types';
import { h } from './dom';
import { figCaption, inline } from './learnInline';

function cellClass(text: string, split: boolean): string {
  const cls: string[] = [];
  if (text === '1') cls.push('bit-1');
  else if (text === '0') cls.push('bit-0');
  if (split) cls.push('learn-table-split');
  return cls.join(' ');
}

/** `table.learn-table`。1 は `.bit-1`・0 は `.bit-0`、inputs の列の右に `.learn-table-split`、hl の行は `.hl`。 */
export function tableEl(t: TableData): HTMLTableElement {
  const splitAt = t.inputs ?? -1; // この番号の列の右に線
  const cell = <K extends 'th' | 'td'>(tag: K, text: string, i: number): HTMLElementTagNameMap[K] => {
    const cls = cellClass(tag === 'td' ? text : '', i === splitAt - 1);
    return h(tag, cls ? { class: cls } : {}, text);
  };
  const head = h('thead', {}, h('tr', {}, ...t.head.map((x, i) => cell('th', x, i))));
  const body = h('tbody', {}, ...t.rows.map((r, y) => h('tr', t.hl?.includes(y) ? { class: 'hl' } : {}, ...r.map((x, i) => cell('td', x, i)))));
  return h('table', { class: 'learn-table' }, head, body);
}

/** 図としての表: `figure.learn-figure.learn-table-fig` に表と `figcaption`。 */
export function tableFigureEl(t: TableData): HTMLElement {
  return h('figure', { class: 'learn-figure learn-table-fig' }, tableEl(t), figCaption(t.caption));
}

/** 本文のブロックとしての表: 表の下に小さく `caption`。 */
export function tableBlockEl(t: TableData): HTMLElement {
  return h('div', { class: 'learn-table-block' }, tableEl(t), t.caption ? h('p', { class: 'learn-table-caption' }, ...inline(t.caption)) : null);
}
