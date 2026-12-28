// 実験室のグラフの表示の状態(T125〜T127)。純粋。実験室を開いている間だけ覚える(セーブしない)。

import { isGateType } from '../board/gates';
import { isLatchType } from '../board/latches';
import type { BoardState } from '../board/model';
import type { ChScale } from './scopeScale';

export interface LabGraphView {
  /** 測定点の並び(probeLabels)ごと。足りなければ false とみなす。T125。電流計の電流には使わない */
  hidden: readonly boolean[];
  /** T184。隠している電流計の名前(「電流1」など)。入っていない電流は出す(置いたら最初から出す) */
  hiddenCurrents: readonly string[];
  /** T126。null = 全体 */
  time: { center: number; div: number } | null;
  /** T126。null = 自動。shift は上下の移動(整数。1 目盛り = div ずつ。+ が上。T256) */
  volt: { div: number; shift: number } | null;
  /** T127。0〜2 本 [V] */
  cursors: readonly number[];
  /** T130。グラフの種類 */
  mode: GraphMode;
  /** T130。スペクトルの周波数の軸 */
  freqAxis: 'lin' | 'log';
  /** T130。スペクトルの縦軸(V か dBV) */
  vAxis: 'v' | 'db';
  /** T278。スペクトルの区間の長さ [s](再生の時刻のまわり)。null = 波形で見えている区間の全体 */
  fftSpan: number | null;
  /** T131。周波数特性の入力(信号源の並びの何番目か)・範囲(SWEEP_RANGES の番号)・周波数の軸・位相を出すか */
  sweepInput: number;
  sweepRange: number;
  bodeAxis: 'lin' | 'log';
  bodePhase: boolean;
  /** T299。XY の「縦横をそろえる」(正方形・同じ縮尺・±xyHalf V 固定)。古い保存に欄がなくても false・6 になる */
  xySquare: boolean;
  /** T299。縦横をそろえたときの半分の範囲 [V]。XY_HALVES の 5 段 */
  xyHalf: number;
  /** T388。タイミングチャートの 0・1 の数字。null = 自動(盤に論理ゲートかラッチがあれば出す) */
  bits: boolean | null;
  /** T386。オシロの縦軸。out = OUT と同じ軸、own = CH ごと */
  chAxis: 'out' | 'own';
  /** T386。CH ごとの目盛りと位置。null = 自動(線に合わせる)。chAxis が 'out' の間も覚えておく */
  ch: readonly [ChScale | null, ChScale | null];
}

/** グラフの種類。波形・タイミング(信号ごとの段。T387)・XY(測定点が 2 つ以上)・I-V(トレーサーがあるとき。T293)・スペクトル・周波数特性(信号源が 1 つ以上)。 */
export type GraphMode = 'wave' | 'timing' | 'xy' | 'iv' | 'spectrum' | 'bode';

export const GRAPH_MODE_LABELS: Readonly<Record<GraphMode, string>> = { wave: '波形', timing: 'タイミング', xy: 'XY', iv: 'I-V', spectrum: 'スペクトル', bode: '周波数特性' };


export const DEFAULT_LAB_VIEW: LabGraphView = { hidden: [], hiddenCurrents: [], time: null, volt: null, cursors: [], mode: 'wave', freqAxis: 'log', vAxis: 'db', fftSpan: 0.05, sweepInput: 0, sweepRange: 1, bodeAxis: 'log', bodePhase: true, xySquare: false, xyHalf: 6, bits: null, chAxis: 'out', ch: [null, null] };

/** タイミングチャートに 0・1 の数字を出すか(T388)。 */
export const showBits = (view: LabGraphView, board: BoardState | undefined): boolean =>
  view.bits ?? (board?.parts.some((p) => isGateType(p.type) || isLatchType(p.type)) ?? false);

/** CH c の目盛りと位置を変える(null = 自動に戻す。T386)。変わらなければ同じ参照。 */
export function setChScale(view: LabGraphView, c: 0 | 1, scale: ChScale | null): LabGraphView {
  if (view.ch[c] === scale) return view;
  const ch: [ChScale | null, ChScale | null] = [view.ch[0], view.ch[1]];
  ch[c] = scale;
  return { ...view, ch };
}

/** XY を選べるか(T294): 電圧の測定点が 2 つ以上、または 電圧が 1 つ以上で電流計が 1 つ以上。 */
export const xyAvailable = (probeCount: number, currentCount = 0): boolean => probeCount >= 2 || (probeCount >= 1 && currentCount >= 1);

/** XY が選べないとき・信号源がなければ周波数特性、トレーサーがなければ I-V は選べないので波形に戻す。probeCount は電圧の測定点の数。 */
export const effectiveMode = (view: LabGraphView, probeCount: number, sourceCount = 1, tracerCount = 1, currentCount = 0): GraphMode =>
  (view.mode === 'xy' && !xyAvailable(probeCount, currentCount)) || (view.mode === 'bode' && sourceCount < 1) || (view.mode === 'iv' && tracerCount < 1) ? 'wave' : view.mode;

/** 盤のトレーサーが 0 → 1 個以上になったとき(置いた・貼り付けた・回路を開いた)は I-V にする(T293)。それ以外は同じ参照。 */
export const modeOnTracerChange = (view: LabGraphView, before: number, after: number): LabGraphView =>
  before < 1 && after >= 1 && view.mode !== 'iv' ? { ...view, mode: 'iv' } : view;

/** 盤のペンが 0 → 1 個以上になったとき(置いた・貼り付けた・回路を開いた)は XY・縦横をそろえるにする(T299)。それ以外は同じ参照。 */
export const modeOnPenChange = (view: LabGraphView, before: number, after: number): LabGraphView =>
  before < 1 && after >= 1 && (view.mode !== 'xy' || !view.xySquare) ? { ...view, mode: 'xy', xySquare: true } : view;

/** 縦横をそろえたときの半分の範囲 [V] の 5 段(T299。大きいほど粗い)。 */
export const XY_HALVES: readonly number[] = [1.5, 3, 6, 12, 24];
export const XY_HALF_DEFAULT = 6;

/** 縦横をそろえた XY の範囲の拡大(+1 = 狭く)・縮小(−1 = 広く)。端では同じ参照。保存の古い値は既定として扱う(T299)。 */
export function zoomXyHalf(view: LabGraphView, dir: 1 | -1): LabGraphView {
  const cur = XY_HALVES.indexOf(view.xyHalf);
  const i = cur === -1 ? XY_HALVES.indexOf(XY_HALF_DEFAULT) : cur;
  const next = XY_HALVES[i + (dir === 1 ? -1 : 1)];
  return next === undefined ? view : { ...view, xyHalf: next };
}

/** 測定点 p を隠していれば true。 */
export const isHidden = (view: LabGraphView | undefined, p: number): boolean => view?.hidden[p] === true;

/** 測定点 p の表示・非表示を入れ替えた新しい状態。 */
export function toggleHidden(view: LabGraphView, p: number): LabGraphView {
  const hidden = Array.from({ length: Math.max(view.hidden.length, p + 1) }, (_, i) => view.hidden[i] === true);
  hidden[p] = !hidden[p];
  return { ...view, hidden };
}

/**
 * 測定点 p を隠していれば true(T184)。current は実験室の電流計の名前で、あれば名前で見る
 * (hiddenCurrents に入っていれば隠す)。電圧と単元の面の電流は番号ごとの hidden。
 */
export const isProbeHidden = (view: LabGraphView | undefined, p: number, current?: string): boolean =>
  current !== undefined ? (view?.hiddenCurrents ?? []).includes(current) : isHidden(view, p);

/** 電流計 name の出し隠しを入れ替えた新しい状態。 */
export function toggleCurrent(view: LabGraphView, name: string): LabGraphView {
  const hidden = view.hiddenCurrents.includes(name);
  return { ...view, hiddenCurrents: hidden ? view.hiddenCurrents.filter((n) => n !== name) : [...view.hiddenCurrents, name] };
}

/** 隠した測定点の項目を除く(縦軸の範囲に入れないため)。 */
export function visibleItems<T>(items: readonly T[], view: LabGraphView | undefined): T[] {
  return items.filter((_, p) => !isHidden(view, p));
}

// ---- 拡大(T126)。時間は横 10 目盛り × s/div、電圧は縦 8 目盛り × V/div ----

/** 1-2-5 の並び(lo〜hi)。 */
function series125(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) {
      const v = Number((m * 10 ** e).toPrecision(3));
      if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
    }
  }
  return out;
}

/** 時間の目盛りの大きさ [s/div](10 µs〜5 s)。 */
export const TIME_DIVS: readonly number[] = series125(1e-5, 5);
/** 電圧の目盛りの大きさ [V/div](1 mV〜5 V)。 */
export const VOLT_DIVS: readonly number[] = series125(1e-3, 5);
/** 横の目盛りの数。窓の幅 = TIME_GRID × div。 */
export const TIME_GRID = 10;
/** 縦の目盛りの数。範囲 = VOLT_GRID × div。 */
export const VOLT_GRID = 8;

/** 観測時間 durationS で選べる時間の div(窓の幅が観測時間より短いもの)。 */
export const selectableTimeDivs = (durationS: number): number[] => TIME_DIVS.filter((d) => TIME_GRID * d < durationS);

/** 中心を、幅 TIME_GRID × div の窓が 0〜durationS に収まる範囲に丸める。 */
function clampCenter(center: number, div: number, durationS: number): number {
  const half = (TIME_GRID * div) / 2;
  return Math.min(Math.max(center, half), Math.max(half, durationS - half));
}

/** 横軸の範囲。time が null なら全体。拡大中は center ± 5·div を 0〜durationS に収める(幅は変えない)。 */
export function timeWindow(view: LabGraphView, durationS: number): { t0: number; t1: number } {
  const time = view.time;
  if (time === null || TIME_GRID * time.div >= durationS) return { t0: 0, t1: durationS };
  const width = TIME_GRID * time.div;
  const t0 = Math.min(Math.max(0, time.center - width / 2), durationS - width);
  return { t0, t1: t0 + width };
}

/** T278。スペクトルの区間の選び方 [s](null は全体)。 */
export const FFT_SPANS: readonly (number | null)[] = [null, 0.02, 0.05, 0.1];

/**
 * スペクトルの区間(T278)。fftSpan が null なら timeWindow と同じ。そうでなければ t を中心に fftSpan
 * (観測時間より長ければ全体)。0〜durationS からはみ出すときは、幅を保ってずらす。
 */
export function spectrumWindow(view: LabGraphView, durationS: number, t: number): { t0: number; t1: number } {
  const span = view.fftSpan;
  if (span === null) return timeWindow(view, durationS);
  if (span >= durationS) return { t0: 0, t1: durationS };
  const t0 = Math.min(Math.max(0, t - span / 2), durationS - span);
  return { t0, t1: t0 + span };
}

/** 時間の拡大(+1)・縮小(−1)。中心は at。全体から +1 は選べる最大の div、最大の div から −1 は全体。 */
export function zoomTime(view: LabGraphView, dir: 1 | -1, durationS: number, at: number): LabGraphView {
  const divs = selectableTimeDivs(durationS);
  if (divs.length === 0) return view;
  const cur = view.time === null ? -1 : divs.findIndex((d) => Math.abs(d - (view.time?.div ?? 0)) < d * 1e-6);
  let next: number | null;
  if (dir === 1) {
    if (cur === 0) return view; // いちばん細かい
    next = cur === -1 ? divs[divs.length - 1] : divs[cur - 1];
  } else {
    if (cur === -1) return view; // 全体
    next = cur + 1 < divs.length ? divs[cur + 1] : null;
  }
  return { ...view, time: next === null ? null : { center: clampCenter(at, next, durationS), div: next } };
}

/** 窓を幅の半分だけ dir の向きにずらす(端で止まる)。全体のときは何もしない。 */
export function panTime(view: LabGraphView, dir: 1 | -1, durationS: number): LabGraphView {
  const time = view.time;
  if (time === null) return view;
  const start = clampCenter(time.center, time.div, durationS);
  const center = clampCenter(start + (dir * TIME_GRID * time.div) / 2, time.div, durationS);
  return center === time.center ? view : { ...view, time: { ...time, center } };
}

/** 再生の時刻 t が窓の外に出たら、t を中心に窓を移す(ページ送り)。 */
export function followTime(view: LabGraphView, t: number, durationS: number): LabGraphView {
  const time = view.time;
  if (time === null) return view;
  const { t0, t1 } = timeWindow(view, durationS);
  if (t >= t0 && t <= t1) return view;
  return { ...view, time: { ...time, center: clampCenter(t, time.div, durationS) } };
}

/**
 * 電圧の拡大(+1)・縮小(−1)。自動から +1 は、今の縦の範囲 autoSpan を 8 で割った値以上の最小の div。
 * 最大の div から −1 は自動。
 */
export function zoomVolt(view: LabGraphView, dir: 1 | -1, autoSpan: number): LabGraphView {
  const divs = VOLT_DIVS;
  const volt = view.volt;
  if (volt === null) {
    if (dir === -1) return view;
    const want = autoSpan / VOLT_GRID;
    const div = divs.find((d) => d >= want * (1 - 1e-9)) ?? divs[divs.length - 1];
    return { ...view, volt: { div, shift: 0 } };
  }
  const cur = divs.findIndex((d) => Math.abs(d - volt.div) < d * 1e-6);
  if (dir === 1) return cur <= 0 ? view : { ...view, volt: { ...volt, div: divs[cur - 1] } };
  return cur + 1 < divs.length && cur !== -1 ? { ...view, volt: { ...volt, div: divs[cur + 1] } } : { ...view, volt: null };
}

/** 電圧の拡大中に、中心を 1 目盛り上げる(+1)・下げる(−1)(T256)。自動のときは何もしない。 */
export function shiftVolt(view: LabGraphView, dir: 1 | -1): LabGraphView {
  return view.volt === null ? view : { ...view, volt: { ...view.volt, shift: view.volt.shift + dir } };
}

/** 縦軸の範囲。volt が null なら auto。固定なら見えている値の (最小 + 最大)/2 を div の倍数に丸め、shift 目盛りずらして ±4·div。 */
export function voltRange(view: LabGraphView, values: readonly ArrayLike<number>[], auto: { lo: number; hi: number }): { lo: number; hi: number } {
  const volt = view.volt;
  if (volt === null) return auto;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of values) {
    for (let i = 0; i < s.length; i++) {
      const v = s[i];
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const mid = lo <= hi ? (lo + hi) / 2 : 0;
  const center = (Math.round(mid / volt.div) + volt.shift) * volt.div;
  const half = (VOLT_GRID / 2) * volt.div;
  return { lo: center - half, hi: center + half };
}

const short3 = (x: number): string => String(Number(x.toPrecision(3)));

/** 目盛りの大きさの表記(「10 ms/div」「500 µs/div」「0.2 V/div」「50 mV/div」)。 */
export function formatDiv(div: number, unit: 's' | 'V'): string {
  if (unit === 's') {
    if (div >= 1) return `${short3(div)} s/div`;
    if (div >= 1e-3) return `${short3(div * 1e3)} ms/div`;
    return `${short3(div * 1e6)} µs/div`;
  }
  return div >= 0.1 ? `${short3(div)} V/div` : `${short3(div * 1e3)} mV/div`;
}

// ---- 水平カーソル(T127)。電圧で持つので、縦の範囲が変わっても同じ電圧の位置に描く ----

/** カーソルの本数を 0 → 1 → 2 → 0 と進める。A は範囲の 3/4、B は 1/4 の高さ。 */
export function cycleCursors(view: LabGraphView, range: { lo: number; hi: number }): LabGraphView {
  const span = range.hi - range.lo;
  const n = view.cursors.length;
  if (n === 0) return { ...view, cursors: [range.lo + 0.75 * span] };
  if (n === 1) return { ...view, cursors: [view.cursors[0], range.lo + 0.25 * span] };
  return { ...view, cursors: [] };
}

/** i 本目のカーソルの電圧を v にする。 */
export function moveCursor(view: LabGraphView, i: number, v: number): LabGraphView {
  if (i < 0 || i >= view.cursors.length || view.cursors[i] === v) return view;
  return { ...view, cursors: view.cursors.map((c, j) => (j === i ? v : c)) };
}

/** カーソルの電圧の文字(有効数字 3 桁。「2.50 V」「−1.20 V」。0.001 V 未満は mV)。 */
export function formatCursorVolts(v: number): string {
  const x = Math.abs(v) < 1e-9 ? 0 : v;
  const abs = Math.abs(x);
  const body = abs !== 0 && abs < 1e-3 ? `${Number((abs * 1e3).toPrecision(3))} mV` : `${abs >= 1000 ? abs.toFixed(0) : abs.toPrecision(3)} V`;
  return x < 0 ? `−${body}` : body;
}

/** 読みの文字。0 本は空、1 本は「A 2.50 V」、2 本は「A 2.50 V B −1.20 V ΔV 3.70 V」。 */
export function cursorReadout(cursors: readonly number[]): string {
  const parts = cursors.slice(0, 2).map((v, i) => `${'AB'[i]} ${formatCursorVolts(v)}`);
  if (cursors.length >= 2) parts.push(`ΔV ${formatCursorVolts(Math.abs(cursors[0] - cursors[1]))}`);
  return parts.join(' ');
}

/** 電圧 v → 画面の y(下端 y0 が lo、上端 y1 が hi)。 */
export const voltToY = (v: number, y0: number, y1: number, lo: number, hi: number): number => y0 - ((y0 - y1) * (v - lo)) / (hi - lo);

/** 画面の y → 電圧(voltToY の逆)。 */
export const yToVolt = (y: number, y0: number, y1: number, lo: number, hi: number): number => lo + ((y0 - y) * (hi - lo)) / (y0 - y1);

/** 電圧の拡大を「全体」に戻す(上下の移動も消える。パズルの面の「出力」。T257)。変わらなければ同じ参照。 */
export const resetVolt = (view: LabGraphView): LabGraphView => (view.volt === null ? view : { ...view, volt: null });
