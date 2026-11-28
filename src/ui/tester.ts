import { wireGridPoints } from '../board/layout';
import { sampleIndex } from '../board/wireFlow';
import type { BoardState, GridPoint, Marker } from '../board/model';
import type { Evaluation } from '../stages/evaluate';
import { formatTime } from './format';
import { connectionPoints } from './wiring';

/** 電圧は GND に対する値。観測時間の全ステップから求める。 */
export interface TesterReading {
  final: number;
  min: number;
  max: number;
}

/** テスターに読める最大のピンの数。 */
export const MAX_PINS = 2;

export const pointKey = (p: GridPoint): string => `${p.x},${p.y}`;

/** 評価から、格子点の電圧を読む。対応する節点がない点・検証エラーのある盤では null。 */
export function testerReading(evaluation: Evaluation | null, point: GridPoint): TesterReading | null {
  if (!evaluation?.sim || !evaluation.pointNodes) return null;
  const node = evaluation.pointNodes[pointKey(point)];
  if (node === undefined) return null;
  const series = evaluation.sim.voltages[node];
  if (!series || series.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const v of series) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { final: series[series.length - 1], min, max };
}

/** 時刻 t [s] に最も近いステップの、その点の電圧(止めた時刻のテスター。T86)。読めない条件は testerReading と同じ(null)。 */
export function voltageAt(evaluation: Evaluation | null, point: GridPoint, t: number): number | null {
  if (!evaluation?.sim || !evaluation.pointNodes) return null;
  const node = evaluation.pointNodes[pointKey(point)];
  if (node === undefined) return null;
  const series = evaluation.sim.voltages[node];
  if (!series || series.length === 0) return null;
  return series[sampleIndex(evaluation.sim, t)] ?? null;
}

/** 止めた時刻の吹き出しの文字。「2.31 V (2.31 s)」。読めなければ「—」。 */
export function formatAtTime(v: number | null, t: number, durationS = 1, lab = false): string {
  return v === null ? '—' : `${formatVolts(v)} (${formatTime(t, durationS, lab)})`;
}

/**
 * その点の電圧を観測時間で n 点に間引いた列(テスターのミニ波形用)。最初と最後のステップを含む等間隔。
 * ステップが n 以下ならそのまま写す。読めない条件は testerReading と同じ(null)。
 */
export function testerSeries(evaluation: Evaluation | null, point: GridPoint, n = 60): Float64Array | null {
  if (!evaluation?.sim || !evaluation.pointNodes) return null;
  const node = evaluation.pointNodes[pointKey(point)];
  if (node === undefined) return null;
  const series = evaluation.sim.voltages[node];
  if (!series || series.length === 0) return null;
  const len = series.length;
  const count = Math.max(1, Math.min(n, len));
  const out = new Float64Array(count);
  for (let k = 0; k < count; k++) out[k] = series[count === 1 ? len - 1 : Math.round((k * (len - 1)) / (count - 1))];
  return out;
}

/** 変化が小さい(≤ 0.02 V または ≤ 2%)読み取りか。 */
export function isSteady(r: TesterReading): boolean {
  const span = r.max - r.min;
  return span <= 0.02 || span <= 0.02 * Math.max(Math.abs(r.max), Math.abs(r.min));
}

/** 電圧の文字(小数 2 桁。-0.00 にはしない)。 */
export function formatVolts(v: number): string {
  const t = v.toFixed(2);
  return `${t === '-0.00' ? '0.00' : t} V`;
}

/** 吹き出しの文字。読めない点は「—」。 */
export function formatReading(r: TesterReading | null): string {
  if (!r) return '—';
  if (isSteady(r)) return formatVolts(r.final);
  return `最後 ${formatVolts(r.final)}(${r.min.toFixed(2)}〜${formatVolts(r.max)})`;
}

/** 2 点の差(最後の時刻での絶対値)の文字。どちらかが読めなければ「—」。 */
export function formatDifference(a: TesterReading | null, b: TesterReading | null): string {
  if (!a || !b) return '2 点の差 —';
  return `2 点の差 ${formatVolts(Math.abs(a.final - b.final))}`;
}

/** ピンの立て外し。同じ点なら外す。立てて MAX_PINS を超えたら古いほうから消す。 */
export function togglePin(pins: readonly GridPoint[], p: GridPoint): GridPoint[] {
  const k = pointKey(p);
  if (pins.some((q) => pointKey(q) === k)) return pins.filter((q) => pointKey(q) !== k);
  return [...pins, p].slice(-MAX_PINS);
}

/** ピンを立てられる点: 接続点(端子・マーカー・配線の端点)と、配線の線分上のすべての格子点。重複なし。 */
export function testerPoints(board: BoardState, markers: readonly Marker[]): GridPoint[] {
  const seen = new Set<string>();
  const out: GridPoint[] = [];
  const add = (p: GridPoint): void => {
    const k = pointKey(p);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ x: p.x, y: p.y });
  };
  for (const p of connectionPoints(board, markers)) add(p);
  for (const w of board.wires) for (const p of wireGridPoints(w)) add(p);
  return out;
}
