// 実験室の設定・信号源のシートの並べ方(DOM に触れない)。

/**
 * 昇順の値(時間 [s]・速さ [Hz])を桁ごとに 1 行にする並べ方。starts は各行の先頭の値、
 * columns はグリッドの列の数(ふだんは 3。一覧にない値が足されて 4 つになる桁があれば、それに合わせる)。
 */
export function decadeLayout(values: readonly number[]): { starts: ReadonlySet<number>; columns: number } {
  const starts = new Set<number>();
  let decade = NaN;
  let length = 0;
  let columns = 3;
  for (const v of values) {
    const d = Math.floor(Math.log10(v) + 1e-9);
    if (d !== decade) {
      starts.add(v);
      decade = d;
      length = 0;
    }
    columns = Math.max(columns, ++length);
  }
  return { starts, columns };
}
