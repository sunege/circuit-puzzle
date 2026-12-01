// 「動かす」カードの純粋な小関数(T143)。

/** 試した選択肢の集合から、カードが済んだか(2 つ以上試した)。 */
export function tweakDone(tried: ReadonlySet<number>): boolean {
  return tried.size >= 2;
}

/** 「熱い」「焼けた」の札の文字(ふつうは null)。 */
export function heatBadge(heat: 'ok' | 'hot' | 'burned'): string | null {
  return heat === 'hot' ? '熱い' : heat === 'burned' ? '焼けた' : null;
}

/** 読み値 1 行の文字。「電流 9.00 mA」。 */
export function readingLine(label: string, text: string): string {
  return `${label} ${text}`;
}
