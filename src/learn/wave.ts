// 波形の図と「動かす」の波形の計算(T150。純粋)。描くのは T151・T152。fromS(T170)は startS から描く。
import { evaluateBoard } from '../stages/evaluate';
import type { Evaluation } from '../stages/evaluate';
import { stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { readProbe, sampleUniform } from '../sim/probe';
import { figureBoard } from './figure';
import { tweakBoard } from './tweak';
import type { LessonCard, WaveFigure, WaveMark } from './types';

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
  times: Float64Array; // startS〜durationS の等間隔
  lines: WaveLine[];
}

function timesOf(durationS: number, startS: number): Float64Array {
  const t = new Float64Array(WAVE_POINTS);
  for (let i = 0; i < WAVE_POINTS; i++) t[i] = startS + (i * (durationS - startS)) / (WAVE_POINTS - 1);
  return t;
}

function evaluated(stage: StageDef, ev: Evaluation, what: string): NonNullable<Evaluation['sim']> {
  if (ev.issues.length > 0 || !ev.sim) throw new Error(`${what}のボードが不正です: ${ev.issues.join(' / ')}`);
  return ev.sim;
}

/** 面の印(markers)の電圧の線(測定点にない名前) */
function markerLine(stage: StageDef, ev: Evaluation, sim: NonNullable<Evaluation['sim']>, label: string, startS: number, outLabel: string): WaveLine {
  const m = stageMarkers(stage).find((q) => q.label === label);
  const node = m ? ev.pointNodes?.[`${m.x},${m.y}`] : undefined;
  if (node === undefined) throw new Error(`測定点・印 ${label} がありません(または回路につながっていません)`);
  return { label: outLabel, kind: 'voltage', values: sampleUniform(sim.times, readProbe(sim, { kind: 'voltage', node }), WAVE_POINTS, startS) };
}

function lineOf(stage: StageDef, ev: Evaluation, sim: NonNullable<Evaluation['sim']>, label: string, startS: number, outLabel = label): WaveLine {
  const i = ev.probeLabels.indexOf(label);
  const probe = ev.probes[i];
  if (i < 0 || !probe) return markerLine(stage, ev, sim, label, startS, outLabel);
  return { label: outLabel, kind: probe.kind, values: sampleUniform(sim.times, readProbe(sim, probe), WAVE_POINTS, startS) };
}

const figCache = new WeakMap<WaveFigure, WaveData>();

/** 波形の図のデータ。図ごとにメモ化する。 */
export function waveFigureData(stage: StageDef, fig: WaveFigure): WaveData {
  let data = figCache.get(fig);
  if (!data) {
    const ev = evaluateBoard(stage, figureBoard(stage, fig));
    const sim = evaluated(stage, ev, `単元のステージ ${stage.id} の図`);
    const labels = fig.probes ?? ev.probeLabels;
    const startS = fig.fromS ?? 0;
    data = { durationS: stage.durationS, startS, times: timesOf(stage.durationS, startS), lines: labels.map((l) => lineOf(stage, ev, sim, l, startS)) };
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
    data = { durationS: stage.durationS, startS, times: timesOf(stage.durationS, startS), lines };
    tweakCache.set(card, data);
  }
  return data;
}

/** 縦軸の範囲。0 と全部の値と印の v を含み、上に 1 割ほどの余白(lo が 0 より下なら下にも)。 */
export function waveYRange(lines: readonly WaveLine[], marks: readonly WaveMark[] = []): { lo: number; hi: number } {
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

