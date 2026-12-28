// 値の書式は盤面側(品物の表示名と共通)に置いた。UI からはここ経由で使う。
import type { SourceParams, Wave } from '../sim/types';
import { TRACER_MODE_LABELS } from '../board/tracer';
import type { TracerParams } from '../board/tracer';
import type { PenParams } from '../board/pen';

export { formatValue } from '../board/items';

const WAVE_NAMES: Record<Wave, string> = { sine: '交流', square: '方形波', triangle: '三角波', saw: 'のこぎり波', noise: '雑音', pluck: 'はじいた音', bits: 'ビット列' };

const short = (x: number): string => String(Number(x.toPrecision(3)));
const volts = (amplitude: number, offset: number): string => {
  const a = Math.abs(amplitude);
  return offset === 0 ? `±${short(a)} V` : `${short(offset - a)}〜${short(offset + a)} V`;
};
/** 鍵盤の名前札(T283)。「鍵盤 のこぎり波」 */
export const formatKeyboard = (p: SourceParams): string => `鍵盤 ${KEYBOARD_WAVE_NAMES[p.wave ?? 'saw']}`;
const KEYBOARD_WAVE_NAMES: Record<Wave, string> = { ...WAVE_NAMES, sine: '正弦波' };
/** カーブトレーサーの名前札(T292)。「トレーサー 2 端子」「トレーサー トランジスタ」 */
export const formatTracer = (p: TracerParams): string => `トレーサー ${TRACER_MODE_LABELS[p.mode]}`;
/** お絵かきペンの名前札(T297)。「ペン 4 周」 */
export const formatPen = (p: PenParams): string => `ペン ${p.loops} 周`;
/** 1 マスの長さ: 「500 ms」「1 s」「250 µs」 */
const formatMs = (t: number): string => (t >= 1 ? `${short(t)} s` : t >= 1e-3 ? `${short(t * 1e3)} ms` : `${short(t * 1e6)} µs`);
export const formatHertz = (hz: number): string => (hz >= 1000 ? `${short(hz / 1000)} kHz` : `${short(hz)} Hz`);

/**
 * 信号源の文字。1 行目は種類・電圧の範囲・周波数(「方形波 0〜5 V・1 Hz」「交流 ±5 V・10 Hz」)。
 * 2 つ目の正弦波があれば 1 行目の種類を「混ざった波」(元が正弦波のとき)にし、2 行目に「＋ ±1 V・200 Hz」。
 * mod(AM)があれば 1 行目の種類を「AM」にし、次の行に「声 100 Hz」。足す波に mod があれば「＋ AM ±6 V・8 kHz・声 150 Hz」。行は \n で区切る。
 */
export function formatSource(p: SourceParams): string {
  const wave = p.wave ?? 'sine';
  const name = p.mod ? (wave === 'sine' ? 'AM' : `${WAVE_NAMES[wave]} AM`) : p.extra && wave === 'sine' ? '混ざった波' : WAVE_NAMES[wave];
  const swing = wave === 'pluck' ? `${short(Math.abs(p.amplitude))} V` : volts(p.amplitude, p.offset ?? 0); // はじいた音は片側の大きさだけ(T247)
  const bits = p.bits ?? '01';
  const tail = wave === 'square' && (p.duty ?? 0.5) !== 0.5 ? `・${short((p.duty ?? 0.5) * 100)}%` : '';
  // ビット列は並び(9 マス以上は「16 マス」)と 1 マスの長さ。周波数は書かない
  const first = wave === 'bits' ? `${name} ${swing}・${bits.length <= 8 ? bits : `${bits.length} マス`}・1 マス ${formatMs(1 / p.hz)}` : `${name} ${swing}・${formatHertz(p.hz)}${tail}`;
  const lines = [first];
  if (p.mod) lines.push(`声 ${formatHertz(p.mod.hz)}`);
  if (p.extra) {
    const m = p.extra.mod;
    lines.push(`＋ ${m ? 'AM ' : ''}${volts(p.extra.amplitude, 0)}・${formatHertz(p.extra.hz)}${m ? `・声 ${formatHertz(m.hz)}` : ''}`);
  }
  return lines.join('\n');
}

/** 電圧・電流の「ずれ」を表示用にする。小数 1〜2 桁(例: 0.8、1.5、0.35)。単位は V か mA(x は V か A で渡す)。 */
export function formatQuantity(x: number, unit: 'V' | 'mA'): string {
  const v = unit === 'mA' ? x * 1000 : x;
  const one = v.toFixed(1);
  const two = v.toFixed(2);
  return `${Number(one) === Number(two) ? one : two} ${unit}`;
}

/** 電流の大きさ(絶対値)を有効数字 3 桁で。1 A 以上は A、1 mA 以上は mA、それ未満は µA、1 µA 未満は「< 1 µA」。向きは矢印で見せるので符号は付けない。 */
export function formatCurrent(amps: number): string {
  const a = Math.abs(amps);
  const reaches = (x: number): boolean => Number(x.toPrecision(3)) >= 1;
  if (reaches(a)) return `${a.toPrecision(3)} A`;
  if (reaches(a * 1e3)) return `${(a * 1e3).toPrecision(3)} mA`;
  if (reaches(a * 1e6)) return `${(a * 1e6).toPrecision(3)} µA`;
  return '< 1 µA';
}

/**
 * 時刻 t [s] の文字。実験室(lab)で観測時間が 1 s 未満なら ms(「12.5 ms」。T92)。
 * それ以外は従来どおり(1 s 以上は「2.31 s」、1 s 未満は 3 桁「0.025 s」)。
 */
export function formatTime(t: number, durationS: number, lab = false): string {
  if (lab && durationS < 1) return `${short(t * 1000)} ms`;
  return `${t.toFixed(durationS < 1 ? 3 : 2)} s`;
}

/** 観測時間の選択肢の文字(「10 ms」「2 s」)。 */
export function formatDuration(durationS: number): string {
  return durationS < 1 ? `${short(durationS * 1000)} ms` : `${short(durationS)} s`;
}
