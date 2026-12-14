// 「学ぶ」の文の書式(T146): 強調と、式の箱・ポイント・注意。数式は MathML(T315)。
import { parseInline } from '../../learn/richText';
import type { LessonBlock } from '../../learn/types';
import { h } from '../dom';
import { mathEl } from '../learnMath';
import { tableBlockEl } from '../learnTable';

/** 強調(`**語**`)は strong.learn-em、式(`$…$`)は MathML、ほかはテキスト。 */
export function inline(text: string): Node[] {
  return parseInline(text).map((f) => {
    const node = 'tex' in f ? mathEl(f.tex, 'inline') : document.createTextNode(f.text);
    if (!f.em) return node;
    return h('strong', { class: 'learn-em' }, node);
  });
}

function tagged(cls: string, label: string, text: string): HTMLElement {
  return h('div', { class: cls }, h('span', { class: 'learn-tag' }, label), h('p', {}, ...inline(text)));
}

export function blockEl(block: LessonBlock): HTMLElement {
  if (typeof block === 'string') return h('p', {}, ...inline(block));
  switch (block.kind) {
    case 'formula':
      return h('div', { class: 'learn-formula' }, block.caption ? h('span', { class: 'learn-formula-caption' }, ...inline(block.caption)) : null, h('span', { class: 'learn-formula-text' }, 'tex' in block ? mathEl(block.tex, 'block') : block.text));
    case 'point':
      return tagged('learn-point', 'ポイント', block.text);
    case 'warn':
      return tagged('learn-warn', '注意', block.text);
    case 'table':
      return tableBlockEl(block);
  }
}
