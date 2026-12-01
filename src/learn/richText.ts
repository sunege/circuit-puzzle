// 文の中の強調 `**語**`(T146)。
export function parseInline(text: string): { text: string; em: boolean }[] {
  const out: { text: string; em: boolean }[] = [];
  text.split('**').forEach((t, i) => {
    if (t !== '') out.push({ text: t, em: i % 2 === 1 });
  });
  return out;
}

/** `**` が偶数個か */
export function hasPairedEmphasis(text: string): boolean {
  return (text.split('**').length - 1) % 2 === 0;
}
