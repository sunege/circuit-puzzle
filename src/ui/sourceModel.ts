// 信号源のシートの計算(DOM に触れない。T390)。下・上・中心と offset・amplitude の行き来、数の読み取りと表示、次の値。
import type { SourceParams } from '../sim/types';

/** 周波数の範囲 [Hz]。100 kHz は AM ラジオの面の 40 kHz が入る大きさ */
export const HZ_MIN = 0.01;
export const HZ_MAX = 100000;
/** 電圧の範囲 [V]。200 V は面で使う 141.4 V が入る大きさ */
export const VOLT_MAX = 200;
/** 大きさ(±)の下限 [V] */
export const AMP_MIN = 0.001;
/** デューティ比の範囲 [%] */
export const DUTY_MIN = 1;
export const DUTY_MAX = 99;

/** 浮動小数点の端数(0.1 + 0.2 など)を落とす。 */
const tidy = (x: number): number => Number(x.toPrecision(9));

/** 波の下の電圧。振れ幅が負(逆向きの波)でも、下は小さいほう。 */
export const lowOf = (p: SourceParams): number => tidy((p.offset ?? 0) - Math.abs(p.amplitude));
/** 波の上の電圧。 */
export const highOf = (p: SourceParams): number => tidy((p.offset ?? 0) + Math.abs(p.amplitude));

/** 中心を center にする。0 なら offset を持たない形に。 */
export function withCenter(p: SourceParams, center: number): SourceParams {
  const { offset: _offset, ...rest } = p;
  return center === 0 ? rest : { ...rest, offset: center };
}

/** 下と上の電圧にする。振れ幅の符号(逆向きの波)は保つ。 */
export function withRange(p: SourceParams, low: number, high: number): SourceParams {
  const sign = p.amplitude < 0 ? -1 : 1;
  return withCenter({ ...p, amplitude: tidy((sign * (high - low)) / 2) }, tidy((high + low) / 2));
}

/** 大きさ(±)にする。振れ幅の符号(逆向きの波)は保つ。 */
export function withSize(p: SourceParams, size: number): SourceParams {
  return { ...p, amplitude: p.amplitude < 0 ? -size : size };
}

/** 1-2-5 の並びの次(dir = 1)・前(−1)の値。 */
export function step125(v: number, dir: 1 | -1): number {
  if (!(v > 0)) return dir === 1 ? AMP_MIN : v;
  const e = Math.floor(Math.log10(v) + 1e-9);
  const all = [e - 1, e, e + 1].flatMap((k) => [1, 2, 5].map((m) => tidy(m * 10 ** k)));
  const eps = v * 1e-6;
  return dir === 1 ? (all.find((x) => x > v + eps) ?? v) : ([...all].reverse().find((x) => x < v - eps) ?? v);
}

/** step の倍数の次(dir = 1)・前(−1)の値。 */
export function stepLinear(v: number, dir: 1 | -1, step: number): number {
  const k = v / step;
  return tidy((dir === 1 ? Math.floor(k + 1e-6) + 1 : Math.ceil(k - 1e-6) - 1) * step);
}

/** 「1.5k」「100m」「２０」「−3.3」「5V」を読む。読めなければ null。k は 1000 倍、m は 1/1000。 */
export function parseNumber(text: string): number | null {
  const s = text.normalize('NFKC').replace(/[−ー–]/g, '-').replace(/\s/g, '');
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))([kKm]?)(?:Hz|hz|V|v|%|°)?$/.exec(s);
  if (!m) return null;
  const scale = m[2] === '' ? 1 : m[2] === 'm' ? 1e-3 : 1e3;
  return tidy(Number(m[1]) * scale);
}

/** 欄に出す数(有効数字 4 桁。負の記号は「−」)。 */
export const showNumber = (v: number): string => String(Number(v.toPrecision(4))).replace('-', '−');

/** 時間を「250 µs」「1 ms」「2 s」で。 */
export function showTime(t: number): string {
  return t >= 1 ? `${showNumber(t)} s` : t >= 1e-3 ? `${showNumber(t * 1e3)} ms` : `${showNumber(t * 1e6)} µs`;
}

/** 欄の値が、ほぼ同じか。 */
export const nearly = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

/** 波の見本に描く時間 [s]。ふつうは遅いほうの成分の 2 周期。 */
export function previewSpan(p: SourceParams): number {
  const wave = p.wave ?? 'sine';
  if (wave === 'pluck') return 0.4;
  if (wave === 'noise') return 20 / p.hz;
  if (wave === 'bits') return (p.bits ?? '01').length / p.hz; // 全部のマス
  const slow = Math.min(p.hz, p.mod?.hz ?? Infinity, p.extra?.hz ?? Infinity, p.extra?.mod?.hz ?? Infinity);
  return 2 / slow;
}

/** 開いたときの電圧の見せ方。中心が 0 でなく、下が 0 V か方形波なら「下と上」、それ以外は「中心と大きさ」。 */
export function startsByRange(p: SourceParams): boolean {
  const offset = p.offset ?? 0;
  return offset !== 0 && (nearly(lowOf(p), 0) || (p.wave ?? 'sine') === 'square' || (p.wave ?? 'sine') === 'bits');
}
