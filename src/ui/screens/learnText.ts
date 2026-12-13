// 「学ぶ」の文の書式(T146): 強調と、式の箱・ポイント・注意。
import { parseInline } from '../../learn/richText';
import type { LessonBlock } from '../../learn/types';
import { h } from '../dom';
import { tableBlockEl } from '../learnTable';

/** 強調(`**語**`)は strong.learn-em、ほかはテキスト。 */
export function inline(text: string): Node[] {
  return parseInline(text).map((f) => {
    const s = 'tex' in f ? `$${f.tex}$` : f.text; // 式は T315 で MathML にする
    if (!f.em) return document.createTextNode(s);
    return h('strong', { class: 'learn-em' }, s);
  });
}

function tagged(cls: string, label: string, text: string): HTMLElement {
  return h('div', { class: cls }, h('span', { class: 'learn-tag' }, label), h('p', {}, ...inline(text)));
}

export function blockEl(block: LessonBlock): HTMLElement {
  if (typeof block === 'string') return h('p', {}, ...inline(block));
  switch (block.kind) {
    case 'formula':
      return h('div', { class: 'learn-formula' }, block.caption ? h('span', { class: 'learn-formula-caption' }, block.caption) : null, h('span', { class: 'learn-formula-text' }, 'tex' in block ? block.tex : block.text));
    case 'point':
      return tagged('learn-point', 'ポイント', block.text);
    case 'warn':
      return tagged('learn-warn', '注意', block.text);
    case 'table':
      return tableBlockEl(block);
  }
}
