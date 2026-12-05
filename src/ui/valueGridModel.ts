// 値の格子(valueGrid.ts)で使う、DOM に触れない計算(T37)。差し込みの行の位置。

/**
 * 描いたチップの上端の位置(offsetTop)から、格子の列数を求める。先頭のチップと同じ行に並ぶチップの数。
 * チップがなければ 1。
 */
export function countColumns(tops: readonly number[]): number {
  if (tops.length === 0) return 1;
  const first = tops[0];
  let n = 0;
  for (const t of tops) {
    if (Math.abs(t - (first ?? 0)) > 1) break;
    n++;
  }
  return Math.max(1, n);
}

/**
 * 選んだチップの行の直後に差し込むとき、差し込みの行の前に来るチップの数。
 * selected が範囲外なら -1(差し込まない)。
 */
export function detailInsertIndex(selected: number, columns: number, count: number): number {
  if (selected < 0 || selected >= count) return -1;
  const cols = Math.max(1, Math.floor(columns));
  return Math.min(count, (Math.floor(selected / cols) + 1) * cols);
}
