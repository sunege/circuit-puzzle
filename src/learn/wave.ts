// 波形の図と「動かす」の波形の計算(T150。純粋)。描くのは T151・T152。fromS(T170)は startS から描く。
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { readProbe, sampleUniform } from '../sim/probe';
import { figureBoard } from './figure';
import { tweakBoard } from './tweak';
import type { LessonCard, SpectrumFigure, WaveFigure, WaveMark } from './types';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

/** グラフの点の数 */
export const WAVE_POINTS = 301;

export interface WaveLine {
  label: string;
  kind: 'voltage' | 'current';
  values: Float64Array; // WAVE_POINTS 個。電流は A のまま
}
export interface WaveData {
  durationS: number;
  startS: number; // 描き始める時刻(fromS。なければ 0)
  endS: number; // 描き終わる時刻(toS。なければ durationS)
  times: Float64Array; // startS〜endS の等間隔
  lines: WaveLine[];
}

function timesOf(endS: number, startS: number): Float64Array {
  const t = new Float64Array(WAVE_POINTS);
  for (let i = 0; i < WAVE_POINTS; i++) t[i] = startS + (i * (endS - startS)) / (WAVE_POINTS - 1);
  return t;
}

function evaluated(stage: StageDef, ev: Evaluation, what: string): NonNullable<Evaluation['sim']> {
  if (ev.issues.length > 0 || !ev.sim) throw new Error(`${what}のボードが不正です: ${ev.issues.join(' / ')}`);
  return ev.sim;
}

/** 測定点か印(markers)の label の、シミュレーションの点そのままの値(間引かない。スペクトルの図も使う) */
export function simSeries(stage: StageDef, ev: Evaluation, sim: NonNullable<Evaluation['sim']>, label: string): { kind: WaveLine['kind']; values: Float64Array } {
  const probe = ev.probes[ev.probeLabels.indexOf(label)];
  if (probe) return { kind: probe.kind, values: readProbe(sim, probe) };
  const m = stageMarkers(stage).find((q) => q.label === label);
  const node = m ? ev.pointNodes?.[`${m.x},${m.y}`] : undefined;
  if (node === undefined) throw new Error(`測定点・印 ${label} がありません(または回路につながっていません)`);
  return { kind: 'voltage', values: readProbe(sim, { kind: 'voltage', node }) };
}

function lineOf(stage: StageDef, ev: Evaluation, sim: NonNullable<Evaluation['sim']>, label: string, startS: number, outLabel = label, endS?: number): WaveLine {
  const series = simSeries(stage, ev, sim, label);
  return { label: outLabel, kind: series.kind, values: sampleUniform(sim.times, series.values, WAVE_POINTS, startS, endS) };
}

/** 図の盤(`figureBoard`)を計算する。ボードが不正なら Error */
export function figureSim(stage: StageDef, fig: WaveFigure | SpectrumFigure): { ev: Evaluation; sim: NonNullable<Evaluation['sim']> } {
  const fine = fig.kind === 'wave' && fig.dtS !== undefined ? { ...stage, dtS: fig.dtS } : stage; // 図だけ刻みを細かくできる
  const ev = evaluateBoard(fine, figureBoard(fine, fig));
  return { ev, sim: evaluated(stage, ev, `単元のステージ ${stage.id} の図`) };
}

const figCache = new WeakMap<WaveFigure, WaveData>();

/** 波形の図のデータ。図ごとにメモ化する。 */
export function waveFigureData(stage: StageDef, fig: WaveFigure): WaveData {
  let data = figCache.get(fig);
  if (!data) {
    const { ev, sim } = figureSim(stage, fig);
    const labels = fig.probes ?? ev.probeLabels;
    const startS = fig.fromS ?? 0;
    const endS = fig.toS ?? stage.durationS;
    data = { durationS: stage.durationS, startS, endS, times: timesOf(endS, startS), lines: labels.map((l) => lineOf(stage, ev, sim, l, startS, l, endS)) };
    figCache.set(fig, data);
  }
  return data;
}

const tweakCache = new WeakMap<TweakCard, WaveData>();

/** 「動かす」の波形: 選択肢ごとに、card.probe(省くと面の最初の測定点)の線を 1 本ずつ。カードごとにメモ化する。 */
export function tweakWaveData(stage: StageDef, card: TweakCard): WaveData {
  let data = tweakCache.get(card);
  if (!data) {
    const probe = card.probe ?? stage.probes[0]?.label;
    if (probe === undefined) throw new Error(`単元のステージ ${stage.id} に測定点がありません`);
    const startS = card.fromS ?? 0;
    const lines = card.options.map((opt, i) => {
      const ev = evaluateBoard(stage, tweakBoard(stage, card, i));
      return lineOf(stage, ev, evaluated(stage, ev, `単元のステージ ${stage.id} の選択肢 ${opt.label}`), probe, startS, opt.label);
    });
    data = { durationS: stage.durationS, startS, endS: stage.durationS, times: timesOf(stage.durationS, startS), lines };
    tweakCache.set(card, data);
  }
  return data;
}

function lineNamed(data: WaveData, label: string): WaveLine {
  const line = data.lines.find((l) => l.label === label);
  if (!line) throw new Error(`波形の図に線 ${label} がありません`);
  return line;
}

/** 時刻 t の値(点の間は線形補間。範囲の外は端の値) */
export function sampleAt(times: ArrayLike<number>, values: ArrayLike<number>, t: number): number {
  const n = times.length;
  if (t <= times[0]!) return values[0]!;
  for (let i = 1; i < n; i++) {
    const t1 = times[i]!;
    if (t > t1) continue;
    const t0 = times[i - 1]!;
    return values[i - 1]! + ((values[i]! - values[i - 1]!) * (t - t0)) / (t1 - t0);
  }
  return values[n - 1]!;
}

/** from〜to の折れ線の点。両端は線形補間した値で切る(面積の計算と塗りで共通) */
export function sliceLine(times: ArrayLike<number>, values: ArrayLike<number>, from: number, to: number): { t: number; v: number }[] {
  const out = [{ t: from, v: sampleAt(times, values, from) }];
  for (let i = 0; i < times.length; i++) if (times[i]! > from && times[i]! < to) out.push({ t: times[i]!, v: values[i]! });
  out.push({ t: to, v: sampleAt(times, values, to) });
  return out;
}

/** 線 label の時刻 t の傾き(接線。T316)。t にいちばん近い点の中心差分(端は片側) */
export function waveSlope(data: WaveData, label: string, t: number): number {
  const { values } = lineNamed(data, label);
  const { times } = data;
  let i = 0;
  for (let k = 1; k < times.length; k++) if (Math.abs(times[k]! - t) < Math.abs(times[i]! - t)) i = k;
  const a = Math.max(0, i - 1);
  const b = Math.min(times.length - 1, i + 1);
  return (values[b]! - values[a]!) / (times[b]! - times[a]!);
}

/** 線 label と 0 の間の from〜to の面積(台形の和。T316) */
export function waveArea(data: WaveData, label: string, from: number, to: number): number {
  const pts = sliceLine(data.times, lineNamed(data, label).values, from, to);
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += ((pts[i]!.v + pts[i - 1]!.v) / 2) * (pts[i]!.t - pts[i - 1]!.t);
  return sum;
}

/** 縦軸の範囲。0 と全部の値と印の v を含み、上に 1 割ほどの余白(lo が 0 より下なら下にも)。fixed(拡大図の yFrom・yTo)があればそれをそのまま使う。 */
export function waveYRange(lines: readonly WaveLine[], marks: readonly WaveMark[] = [], fixed?: { lo: number; hi: number }): { lo: number; hi: number } {
  if (fixed) return fixed;
  let lo = 0;
  let hi = 0;
  for (const l of lines) {
    for (const v of l.values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  for (const m of marks) {
    if (m.v === undefined) continue;
    if (m.v < lo) lo = m.v;
    if (m.v > hi) hi = m.v;
  }
  if (hi === 0 && lo === 0) hi = 1;
  const span = hi - lo;
  return { lo: lo < 0 ? lo - span * 0.1 : lo, hi: hi + span * 0.1 };
}

