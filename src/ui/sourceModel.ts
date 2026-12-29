// 信号源のシートの計算(DOM に触れない。T390)。下・上・中心と offset・amplitude の行き来、数の読み取りと表示、次の値。
import type { SourceParams, WaveParams } from '../sim/types';
import { formatDuration } from './format';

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
export const lowOf = (p: WaveParams): number => tidy((p.offset ?? 0) - Math.abs(p.amplitude));
/** 波の上の電圧。 */
export const highOf = (p: WaveParams): number => tidy((p.offset ?? 0) + Math.abs(p.amplitude));

/** 中心を center にする。0 なら offset を持たない形に。 */
export function withCenter(p: WaveParams, center: number): WaveParams {
  const { offset: _offset, ...rest } = p;
  return center === 0 ? rest : { ...rest, offset: center };
}

/** 下と上の電圧にする。振れ幅の符号(逆向きの波)は保つ。 */
export function withRange(p: WaveParams, low: number, high: number): WaveParams {
  const sign = p.amplitude < 0 ? -1 : 1;
  return withCenter({ ...p, amplitude: tidy((sign * (high - low)) / 2) }, tidy((high + low) / 2));
}

/** 大きさ(±)にする。振れ幅の符号(逆向きの波)は保つ。 */
export function withSize(p: WaveParams, size: number): WaveParams {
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

/** 波 1 つの、見本に描く時間 [s]。ふつうは(AM があれば遅いほうの)2 周期。 */
function waveSpan(p: WaveParams): number {
  const wave = p.wave ?? 'sine';
  if (wave === 'pluck') return 0.4;
  if (wave === 'noise') return 20 / p.hz;
  if (wave === 'bits') return (p.bits ?? '01').length / p.hz; // 全部のマス
  return 2 / Math.min(p.hz, p.mod?.hz ?? Infinity);
}

/** 波の見本に描く時間 [s]。合成波があれば、長いほうに合わせる。 */
export const previewSpan = (p: SourceParams): number => Math.max(waveSpan(p), p.extra ? waveSpan(p.extra) : 0);

/** 位相の範囲(±)[°] */
export const PHASE_MAX = 360;

/** 初期位相 [°]。1 周期を超える分は落とす(符号は保つ)。 */
export const phaseDeg = (p: WaveParams): number => tidy(((p.phase ?? 0) % 1) * 360);

/** 初期位相を deg [°] にする。0 なら phase を持たない形に。 */
export function withPhase(p: WaveParams, deg: number): WaveParams {
  const { phase: _phase, ...rest } = p;
  return deg === 0 ? rest : { ...rest, phase: deg / 360 };
}

/** 2 つの位相 [°] が同じ向きか(−90° と 270° は同じ)。 */
export function samePhase(a: number, b: number): boolean {
  const turn = (((a - b) % 360) + 360) % 360;
  return turn < 1e-4 || turn > 360 - 1e-4;
}

/** 開いたときの電圧の見せ方。中心が 0 でなく、下が 0 V か方形波なら「下と上」、それ以外は「中心と大きさ」。 */
export function startsByRange(p: WaveParams): boolean {
  const offset = p.offset ?? 0;
  return offset !== 0 && (nearly(lowOf(p), 0) || (p.wave ?? 'sine') === 'square' || (p.wave ?? 'sine') === 'bits');
}

/**
 * 観測時間が今の波に合わないときの短い注意(シートの下の帯に出す)。合っていれば null。
 * coarse は、今の観測時間では細かく計算しきれないか(`labCoarseNote`)。
 */
export function windowNote(p: SourceParams, durationS: number, coarse: boolean): string | null {
  const head = `観測時間 ${formatDuration(durationS)} では`;
  if (coarse) return `${head}細かく計算しきれません。実験室の「設定」で短くできます`;
  const cut = cutNote(p, durationS, '') ?? (p.extra ? cutNote(p.extra, durationS, '合成波の') : null);
  return cut === null ? null : `${head} ${cut}まで出ます。実験室の「設定」で長くできます`;
}

/** 波 1 つが観測時間に出きらないとき、どこまで出るか。出きれば(くり返さない波も)null。 */
function cutNote(p: WaveParams, durationS: number, whose: string): string | null {
  const wave = p.wave ?? 'sine';
  if (wave === 'noise' || wave === 'pluck') return null;
  const shown = durationS * p.hz; // 出る周期(ビット列はマス)の数
  if (wave === 'bits') {
    const n = (p.bits ?? '01').length;
    return shown >= n - 1e-6 ? null : `${whose} ${n} マスのうち ${Math.floor(shown * 10 + 1e-6) / 10} マス`.trim();
  }
  return shown >= 1 - 1e-6 ? null : `${whose} 1 周期(${showTime(1 / p.hz)})の途中`.trim();
}
