// 波形の CSV(T95): 1 行目 `t [s],OUT1 [V],…`、以下は全ステップ。数値は有効数字 6 桁。
export interface CsvSeries {
  label: string;
  unit: string;
  values: ArrayLike<number>;
}

/** 有効数字 6 桁(1e-9 のような小さい値は指数で書く)。 */
export function csvNumber(x: number): string {
  if (x === 0 || !Number.isFinite(x)) return x === 0 ? '0' : String(x);
  return String(Number(x.toPrecision(6)));
}

export function waveCsv(times: ArrayLike<number>, series: readonly CsvSeries[]): string {
  const head = ['t [s]', ...series.map((s) => `${s.label} [${s.unit}]`)].join(',');
  const rows: string[] = [head];
  for (let i = 0; i < times.length; i++) {
    rows.push([csvNumber(times[i]), ...series.map((s) => csvNumber(s.values[i]))].join(','));
  }
  return rows.join('\n') + '\n';
}
