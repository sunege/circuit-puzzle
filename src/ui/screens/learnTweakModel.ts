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

/** 波形に描く線の見せ方。'main' = いま選んでいる線、'faint' = 前に試した線、null = 描かない。 */
export type WaveRole = 'main' | 'faint' | null;

/** 選択肢ごとの線の見せ方。済んだカードに戻ったとき(done)は全部試した扱いで、最初の選択肢が main。 */
export function waveRoles(count: number, tried: ReadonlySet<number>, current: number, done: boolean): WaveRole[] {
  return Array.from({ length: count }, (_, i) => {
    if (i === current) return 'main';
    return done || tried.has(i) ? 'faint' : null;
  });
}
