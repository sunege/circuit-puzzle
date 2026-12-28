// オシロ(T257)のピンと、ピンの点の電圧の点列。純粋。
import type { GridPoint } from '../board/model';
import type { Evaluation } from '../stages/evaluate';
import { envSeries } from './graphLab';
import { sampleWindow } from './graphRange';
import type { Series, TimeWindow } from './graphRange';
import { pointKey } from './tester';

/** チャンネルの番号(0 = CH1、1 = CH2)。 */
export type ScopeChannel = 0 | 1;

export const SCOPE_CHANNELS: readonly ScopeChannel[] = [0, 1];

/** チャンネルごとのピンの点(なければ null)と、立てた順(古い順)。 */
export interface ScopePins {
  readonly ch: readonly [GridPoint | null, GridPoint | null];
  readonly order: readonly ScopeChannel[];
}

export const NO_SCOPE_PINS: ScopePins = { ch: [null, null], order: [] };

const same = (a: GridPoint | null, b: GridPoint): boolean => a !== null && pointKey(a) === pointKey(b);

/**
 * 盤の点を押したとき: 立っているピンの点なら外す。空いているチャンネルがあれば CH1 → CH2 の順に入れる。
 * 2 本とも立っていれば、先に立てたほうのピンをその点に移す(チャンネルの番号はそのまま)。
 */
export function tapScopePin(pins: ScopePins, p: GridPoint): ScopePins {
  const at = { x: p.x, y: p.y };
  const hit = SCOPE_CHANNELS.find((c) => same(pins.ch[c], at));
  if (hit !== undefined) {
    const ch: [GridPoint | null, GridPoint | null] = [...pins.ch];
    ch[hit] = null;
    return { ch, order: pins.order.filter((c) => c !== hit) };
  }
  const free = SCOPE_CHANNELS.find((c) => pins.ch[c] === null);
  const target = free ?? pins.order[0] ?? 0;
  const ch: [GridPoint | null, GridPoint | null] = [...pins.ch];
  ch[target] = at;
  return { ch, order: [...pins.order.filter((c) => c !== target), target] };
}

/** ピンを全部外す。 */
export const clearScopePins = (pins: ScopePins): ScopePins => (pins.order.length === 0 ? pins : NO_SCOPE_PINS);

/** 立っているピンの数。 */
export const scopePinCount = (pins: ScopePins): number => pins.ch.filter((p) => p !== null).length;

/** ピンの並びの文字(グラフを描き直すかどうかの判定用)。 */
export const scopePinsKey = (pins: ScopePins): string => pins.ch.map((p) => (p ? pointKey(p) : '-')).join('/');

/** 評価から、その点の電圧(ステップごとの値。時刻は evaluation.sim.times)。取れなければ null。 */
export function scopeValues(evaluation: Evaluation | null, point: GridPoint): ArrayLike<number> | null {
  if (!evaluation?.sim || !evaluation.pointNodes) return null;
  const node = evaluation.pointNodes[pointKey(point)];
  if (node === undefined) return null;
  const v = evaluation.sim.voltages[node];
  return v && v.length > 0 ? v : null;
}

/**
 * 評価から、その点の電圧を窓 win の n 点で取る(各点は最も近いステップの値。出力の線と同じ取り方)。
 * 対応する節点がない点・検証エラーのある盤・評価がないときは null。
 * envCols があれば n 点の代わりに列ごとの最小・最大(EnvSeries。速い波の面と実験室。T307・T385)。
 */
export function scopeSeries(evaluation: Evaluation | null, point: GridPoint, win: TimeWindow, n: number, envCols: number | null = null): Series | null {
  const v = scopeValues(evaluation, point);
  if (!v || !evaluation?.sim) return null;
  if (envCols !== null) return envSeries(evaluation.sim.times, v, win, envCols);
  return { t0: win.t0, t1: win.t1, values: sampleWindow(evaluation.sim.times, v, win.t0, win.t1, n) };
}
