// 上線つきの名前(S\u0304・Q\u0304 など)を、字形の合成に頼らず CSS の線で見せる(T382)。合成文字は字体によって上線が右へずれる。
import { h } from './dom';

export interface OverbarPart {
  text: string;
  bar: boolean;
}

/** 文字列を、上線の合成文字(U+0304)が付いた 1 文字と、それ以外に分ける。合成文字は除く。 */
export function overbarParts(text: string): OverbarPart[] {
  return text
    .split(/(.\u0304)/u)
    .filter((t) => t !== '')
    .map((t) => (t.endsWith('\u0304') ? { text: t.slice(0, -1), bar: true } : { text: t, bar: false }));
}

/** 要素の中の文字をたどり、上線つきの文字を `span.overbar` に置き換える。 */
export function drawOverbars(root: HTMLElement): void {
  for (const node of [...root.childNodes]) {
    if (node instanceof HTMLElement) drawOverbars(node);
    else if (node instanceof Text && node.data.includes('\u0304')) {
      node.replaceWith(...overbarParts(node.data).map((p) => (p.bar ? h('span', { class: 'overbar' }, p.text) : p.text)));
    }
  }
}
