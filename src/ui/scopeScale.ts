// オシロの CH ごとの縦軸(T386)。8 目盛りの範囲の規則と、CH の目盛り・位置の操作。純粋。
import { VOLT_DIVS, VOLT_GRID } from './labView';

/** CH の縦軸。div = 1 目盛りの電圧 [V]、pos = 0 V の位置(画面の中央から何目盛り上か。整数)。 */
export interface ChScale {
  div: number;
  pos: number;
}

const HALF = VOLT_GRID / 2;
const MAX_CH_DIV = VOLT_DIVS[VOLT_DIVS.length - 1];
/** 8 目盛りの範囲の 1 目盛り(1-2-5)。5 V より上は OUT の軸だけが使う。 */
const GRID_DIVS: readonly number[] = [...VOLT_DIVS, ...[10, 100, 1000, 10000, 100000].flatMap((e) => [e, 2 * e, 5 * e])];

/** lo〜hi が収まる 8 目盛りの範囲。中央(範囲の中点を目盛りの倍数に丸めた値)± 4 目盛りに全部が収まる最初の目盛り。 */
export function gridRange(lo: number, hi: number): { lo: number; hi: number; div: number } {
  for (const div of GRID_DIVS) {
    const c = Math.round((lo + hi) / 2 / div) * div;
    const eps = div * 1e-6;
    if (lo >= c - HALF * div - eps && hi <= c + HALF * div + eps) return { lo: c - HALF * div, hi: c + HALF * div, div };
  }
  const top = GRID_DIVS[GRID_DIVS.length - 1];
  return { lo: -HALF * top, hi: HALF * top, div: top };
}

/** 線(最小 lo・最大 hi)がちょうど収まる CH の目盛りと位置(自動)。目盛りは 5 V/div まで。 */
export function fitScale(lo: number, hi: number): ChScale {
  const div = Math.min(gridRange(lo, hi).div, MAX_CH_DIV);
  return { div, pos: 0 - Math.round((lo + hi) / 2 / div) };
}

/** 電圧 v の高さ(枠の下端が 0・上端が 1)。 */
export const chFraction = (c: ChScale, v: number): number => (v / c.div + c.pos + HALF) / VOLT_GRID;

/** 目盛りを 1 段細かく(+1)・粗く(−1)。画面の中央の電圧を(整数の目盛りの位置で)保つ。端では同じ参照。 */
export function zoomScale(c: ChScale, dir: 1 | -1): ChScale {
  const div = VOLT_DIVS[VOLT_DIVS.findIndex((d) => Math.abs(d - c.div) < d * 1e-6) - dir];
  return div === undefined ? c : { div, pos: Math.round((c.pos * c.div) / div) + 0 };
}

/** 線を 1 目盛り上げる(+1)・下げる(−1)。 */
export const moveScale = (c: ChScale, dir: 1 | -1): ChScale => ({ ...c, pos: c.pos + dir });
