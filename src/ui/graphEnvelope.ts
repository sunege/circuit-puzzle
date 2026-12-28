// キャリアのある面(envelope の判定。T219)のグラフ: 目標を上下の包絡線の間の帯で描き、出力は区間ごとの最小〜最大の縦の線の束で描く。
import type { EnvelopeBins } from '../judge/envelope';
import { s } from './board/svg';
import type { EnvSeries } from './graphLab';
import type { Series } from './graphRange';

/** 目標の帯の点列(区間の中央に置く)。range は縦軸の範囲を決める値(上と下の両方)。 */
export interface EnvelopeBand {
  hi: Series;
  lo: Series;
  range: Float64Array;
}

/** 目標の包絡線(区間ごとの最大・最小)を、0〜durationS の区間の中央に並べた点列にする。 */
export function envelopeBand(env: EnvelopeBins, durationS: number): EnvelopeBand {
  const n = env.hi.length;
  const half = n > 0 ? durationS / n / 2 : 0;
  const range = new Float64Array(2 * n);
  range.set(env.hi, 0);
  range.set(env.lo, n);
  return { hi: { t0: half, t1: durationS - half, values: env.hi }, lo: { t0: half, t1: durationS - half, values: env.lo }, range };
}

/** 帯の多角形(上の包絡線を左から右、下の包絡線を右から左)。 */
export function envelopeBandPolygon(band: EnvelopeBand, p: number, xs: (series: Series, i: number) => number, y: (v: number) => number): SVGElement {
  const pts: string[] = [];
  const { hi, lo } = band;
  for (let i = 0; i < hi.values.length; i++) pts.push(`${xs(hi, i).toFixed(1)},${y(hi.values[i]).toFixed(1)}`);
  for (let i = lo.values.length - 1; i >= 0; i--) pts.push(`${xs(lo, i).toFixed(1)},${y(lo.values[i]).toFixed(1)}`);
  return s('polygon', { class: `g-target-band probe-${p}`, points: pts.join(' ') });
}

/** 音響モードの実験室(T270)の出力の帯: 測定点ごとに、列の上の端(max)を左から右、下の端(min)を右から左へたどる多角形。EnvSeries でなければ null。 */
export function outputBandPolygon(series: Series, p: number, xs: (series: Series, i: number) => number, y: (v: number) => number): SVGElement | null {
  return bandPolygon(series, `g-out-band probe-${p}`, xs, y);
}

/** 列ごとの最小〜最大の点列を塗る多角形(出力の帯とオシロの帯 T385)。EnvSeries でなければ null。 */
export function bandPolygon(series: Series, cls: string, xs: (series: Series, i: number) => number, y: (v: number) => number): SVGElement | null {
  const e = series as Partial<EnvSeries>;
  if (!e.min || !e.max) return null;
  const pts: string[] = [];
  for (let i = 0; i < e.max.length; i++) pts.push(`${xs(series, i).toFixed(1)},${y(e.max[i]).toFixed(1)}`);
  for (let i = e.min.length - 1; i >= 0; i--) pts.push(`${xs(series, i).toFixed(1)},${y(e.min[i]).toFixed(1)}`);
  return s('polygon', { class: cls, points: pts.join(' ') });
}

/** 出力の縦の線の束を、演出・カーソル用の点の列 [x, 最大の y, x, 最小の y, …] にする。EnvSeries でなければ null。 */
export function zigzagPath(series: Series, x: (i: number) => number, y: (v: number) => number): Float64Array | null {
  const e = series as Partial<EnvSeries>;
  if (!e.min || !e.max) return null;
  const xy = new Float64Array(e.max.length * 4);
  for (let i = 0; i < e.max.length; i++) {
    const px = x(i);
    xy.set([px, y(e.max[i]), px, y(e.min[i])], i * 4);
  }
  return xy;
}
