// 文 1 つ(`**語**` の強調と `$…$` の式)を描く。本文・図の説明が使う(ゲート 71 で learnText.ts から分けた)。
import { parseInline } from '../learn/richText';
import { h } from './dom';
import { mathEl } from './learnMath';

/** 文 1 つを、文字・`strong.learn-em`・`math` の並びにする。 */
export function inline(text: string): Node[] {
  return parseInline(text).map((f) => {
    const node = 'tex' in f ? mathEl(f.tex, 'inline') : document.createTextNode(f.text);
    if (!f.em) return node;
    return h('strong', { class: 'learn-em' }, node);
  });
}

/** 図の説明 `figcaption.learn-figure-caption`(なければ null)。式と強調も描く。 */
export function figCaption(text: string | undefined): HTMLElement | null {
  return text ? h('figcaption', { class: 'learn-figure-caption' }, ...inline(text)) : null;
}
