// 出力の線の画面座標の並び(x, y, x, y, …)。時刻の線の点・つかまえる取っ手が使う。graph.ts から分けた。
import { zigzagPath } from './graphEnvelope';
import type { Series } from './graphRange';

export interface TracePathInput {
  outputs: readonly Series[];
  hidden(p: number): boolean;
  /** i 番目の点の x。 */
  xs(series: Series, i: number): number;
  /** プローブ p の値 → y(軸の外は端に張り付ける)。 */
  yc(p: number): (v: number) => number;
  /** 縦の線の束の面(キャリアのある面・速い波の面)なら、演出は縦の線の束を左から描く。 */
  envelope: boolean;
}

export function tracePaths(o: TracePathInput): Float64Array[] {
  return o.outputs.map((series, p) => {
    if (o.hidden(p)) return new Float64Array(0);
    const yc = o.yc(p);
    const zig = o.envelope ? zigzagPath(series, (i) => o.xs(series, i), yc) : null;
    if (zig) return zig;
    const n = series.values.length;
    const xy = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      xy[i * 2] = o.xs(series, i);
      xy[i * 2 + 1] = yc(series.values[i]);
    }
    return xy;
  });
}
