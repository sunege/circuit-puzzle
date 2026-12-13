// 文の中の強調 `**語**`(T146)と式 `$…$`(T314)。
import { splitMath } from './math';

export type InlineFragment = { text: string; em: boolean } | { tex: string; em: boolean };

/** 強調は式をはさんでも続く。式の中の `**` は強調にしない。`$` が対でなければ MathError */
export function parseInline(text: string): InlineFragment[] {
  const out: InlineFragment[] = [];
  let em = false;
  for (const seg of splitMath(text)) {
    if (seg.math) {
      out.push({ tex: seg.tex, em });
      continue;
    }
    seg.text.split('**').forEach((t, i) => {
      if (i > 0) em = !em;
      if (t !== '') out.push({ text: t, em });
    });
  }
  return out;
}

/** 式の外の `**` が偶数個か(`$` が対であることは先に mathError で確かめる) */
export function hasPairedEmphasis(text: string): boolean {
  const count = splitMath(text).reduce((n, seg) => (seg.math ? n : n + seg.text.split('**').length - 1), 0);
  return count % 2 === 0;
}
