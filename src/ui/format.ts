// 値の書式は盤面側(品物の表示名と共通)に置いた。UI からはここ経由で使う。
import type { SourceParams, Wave, WaveParams } from '../sim/types';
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

/** 波 1 つ分の文字(名前は name)。「方形波 0〜5 V・1 kHz・25%」。ビット列は並び(9 マス以上は「16 マス」)と 1 マスの長さで、周波数は書かない。 */
function formatWave(p: WaveParams, name: string): string {
  const wave = p.wave ?? 'sine';
  const swing = wave === 'pluck' ? `${short(Math.abs(p.amplitude))} V` : volts(p.amplitude, p.offset ?? 0); // はじいた音は片側の大きさだけ(T247)
  const head = name === '' ? swing : `${name} ${swing}`;
  const bits = p.bits ?? '01';
  if (wave === 'bits') return `${head}・${bits.length <= 8 ? bits : `${bits.length} マス`}・1 マス ${formatMs(1 / p.hz)}`;
  const duty = p.duty ?? 0.5;
  return `${head}・${formatHertz(p.hz)}${wave === 'square' && duty !== 0.5 ? `・${short(duty * 100)}%` : ''}`;
}

/** 波の種類の名前。AM なら「AM」「方形波 AM」。ただの正弦波は sine。 */
function waveName(p: WaveParams, sine: string): string {
  const wave = p.wave ?? 'sine';
  if (p.mod) return wave === 'sine' ? 'AM' : `${WAVE_NAMES[wave]} AM`;
  return wave === 'sine' ? sine : WAVE_NAMES[wave];
}

/**
 * 信号源の文字。1 行目は種類・電圧の範囲・周波数(「方形波 0〜5 V・1 Hz」「交流 ±5 V・10 Hz」)。
 * 合成波があれば 1 行目の種類を「混ざった波」(元が正弦波のとき)にし、2 行目に「＋ ±1 V・200 Hz」(正弦波)「＋ 方形波 0〜5 V・200 Hz」。
 * mod(AM)があれば 1 行目の種類を「AM」にし、次の行に「声 100 Hz」。合成波に mod があれば「＋ AM ±6 V・8 kHz・声 150 Hz」。行は \n で区切る。
 */
export function formatSource(p: SourceParams): string {
  const lines = [formatWave(p, waveName(p, p.extra ? '混ざった波' : WAVE_NAMES.sine))];
  if (p.mod) lines.push(`声 ${formatHertz(p.mod.hz)}`);
  if (p.extra) lines.push(`＋ ${formatWave(p.extra, waveName(p.extra, ''))}${p.extra.mod ? `・声 ${formatHertz(p.extra.mod.hz)}` : ''}`);
  return lines.join('\n');
}

/**
 * 名札の、狭い所に置くための短い版(長い順)。
 * ビット列は「0110 / 500 ms」→ 4 マスごとに折った版 → 並びだけ。合成波があれば、波の名前を省いた「±5 V・1 kHz / ＋ 0〜5 V・100 Hz」→「合成波」。
 * ほかの波は空(ふつうの名札だけを使う)。
 */
export function shortSourceTexts(p: SourceParams): string[] {
  if (p.extra) return [[p, p.extra].map(formatBrief).join('\n＋ '), '合成波'];
  if (p.wave !== 'bits') return [];
  const bits = p.bits ?? '01';
  const cell = formatMs(1 / p.hz);
  if (bits.length > 8) return [`${bits.length} マス\n${cell}`, `${bits.length}\nマス`];
  const folded = bits.length > 4 ? `${bits.slice(0, 4)}\n${bits.slice(4)}` : bits;
  return [...new Set([`${bits}\n${cell}`, `${folded}\n${cell}`, folded])];
}

/** 電圧の範囲と周波数(ビット列は並び)だけ。 */
const formatBrief = (p: WaveParams): string => {
  const bits = p.bits ?? '01';
  const pace = p.wave !== 'bits' ? formatHertz(p.hz) : bits.length <= 8 ? bits : `${bits.length} マス`;
  return `${volts(p.amplitude, p.offset ?? 0)}・${pace}`;
};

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
