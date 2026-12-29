// 信号源の見本の、横 1 列ぶん(時間の幅)ごとの下と上の値(DOM に触れない)。
// 列の間に何周期も入る速い波は、点を取ると偽の形(折り返し)になるので、1 周期の下と上をそのまま使う。
import { sourceEmf } from '../sim/source';
import type { AmMod, SourceParams, WaveParams } from '../sim/types';
import { previewSpan } from './sourceModel';

/** 1 列の中で調べる点の数。1 列に 1 周期までの波なら、1 周期に 16 点以上になる */
const SUB = 16;
/** 1 列にこれより多い周期が入ると、線では形が出ない(1 周期 10 点未満) */
const LINE_MAX_CYCLES = 0.1;

type Range = readonly [number, number];
const span2 = (a: number, b: number): Range => (a < b ? [a, b] : [b, a]);
const times = (a: Range, b: Range): Range => {
  const all = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]];
  return [Math.min(...all), Math.max(...all)];
};

/** t のまわりの AM の包絡線の範囲。1 列に 1 周期以上入れば端から端まで。 */
function modRange(mod: AmMod | undefined, t: number, dt: number): Range {
  if (!mod) return [1, 1];
  if (mod.hz * dt >= 1) return [1 - mod.depth, 1 + mod.depth];
  const e = 1 + mod.depth * Math.sin(2 * Math.PI * mod.hz * t);
  return [e, e];
}

/** t のまわりの、中心・AM を除いた波の範囲。 */
function shapeRange(bare: WaveParams, t: number, dt: number): Range {
  const wave = bare.wave ?? 'sine';
  const flat = wave === 'bits' && !/01|10/.test(bare.bits ?? '01'); // 全部同じマス
  if (wave === 'noise' || flat || bare.hz * dt < 1) {
    const v = sourceEmf(bare, t);
    return [v, v];
  }
  if (wave !== 'pluck') return span2(-bare.amplitude, bare.amplitude);
  const v = Array.from({ length: SUB }, (_, k) => sourceEmf(bare, t + k / (SUB * bare.hz))); // はじいた音は、その時刻の 1 周期
  return [Math.min(...v), Math.max(...v)];
}

/** 波 1 つの、t のまわりの範囲を返す関数。 */
function rangeOf(p: WaveParams, dt: number): (t: number) => Range {
  const { mod, offset = 0, ...bare } = p;
  return (t) => {
    const [lo, hi] = times(shapeRange(bare, t, dt), modRange(mod, t, dt));
    return [offset + lo, offset + hi];
  };
}

export interface PreviewColumns {
  /** 列ごとの [下, 上] [V] */
  columns: Range[];
  /** 線では描けない(塗って描く)か */
  dense: boolean;
}

/** 見本の横を count 列に分けて、列ごとの電圧の範囲を求める。 */
export function previewColumns(p: SourceParams, count: number): PreviewColumns {
  const dt = previewSpan(p) / count;
  const { extra, ...main } = p;
  const waves = extra ? [main, extra] : [main];
  const ranges = waves.map((w) => rangeOf(w, dt));
  const columns = Array.from({ length: count }, (_, i): Range => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = 0; k <= SUB; k++) {
      const all = ranges.map((f) => f((i + k / SUB) * dt));
      lo = Math.min(lo, all.reduce((sum, r) => sum + r[0], 0));
      hi = Math.max(hi, all.reduce((sum, r) => sum + r[1], 0));
    }
    return [lo, hi];
  });
  // 雑音は細かい点の並びのまま線で描く。変調が速いときも、線では形が出ない
  const fastest = Math.max(...waves.map((w) => Math.max(w.wave === 'noise' ? 0 : w.hz, w.mod?.hz ?? 0)));
  return { columns, dense: fastest * dt > LINE_MAX_CYCLES };
}
