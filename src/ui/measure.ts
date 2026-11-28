import type { BoardState } from '../board/model';
import type { JudgeResult } from '../judge/judge';
import type { Evaluation } from '../stages/evaluate';
import type { StageDef } from '../stages/types';
import { burnText } from '../stages/burn';
import { diagnose } from '../stages/diagnose';
import { getTarget } from '../stages/target';
import { rippleParts, rippleSummary } from './graph';
import { labHeadParts } from './labParts';
import { measuresOnly } from '../stages/blackBox';
import { oscillationParts, oscillationProbePart, oscillationSummaries } from './oscillationParts';

/** 「出力」で測定した結果。測定した盤面(固定部品込み)と、その評価。 */
export interface Measurement {
  board: BoardState;
  evaluation: Evaluation;
}

/** 測定の状態。none = まだ測っていない、fresh = 今の盤面で測った、stale = 測ったあとで盤が変わった。 */
export type MeasureStatus = 'none' | 'fresh' | 'stale';

export function measureStatus(measurement: Measurement | null, present: BoardState): MeasureStatus {
  if (!measurement) return 'none';
  return measurement.board === present ? 'fresh' : 'stale';
}

/** 測れる評価か(検証エラーがなく、シミュレーションと判定がある)。 */
export function canMeasure(ev: Evaluation | null): boolean {
  return ev !== null && ev.issues.length === 0 && ev.sim !== null && ev.judge !== null;
}

/**
 * 盤の右下に出す警告の文(T44)。ショートが優先、次に火花(どこかの節点が 1000 V を超えた)。なければ null。
 * 火花は知らせるだけで、判定には使わない。
 */
export function boardWarningText(ev: Pick<Evaluation, 'judge' | 'sim'>): string | null {
  if (ev.judge?.short === true) return 'ショートしています';
  const spark = ev.sim?.spark;
  if (!spark) return null;
  return `火花が飛びそうです(${String(Number((spark.volts / 1000).toPrecision(2)))} kV)`;
}

export type MeasureOutcome = 'pass' | 'fail' | 'short';

/** 測定の結果。ショートと、部品が焼けた(T102)ときは合格にしない(実験室は合否を出さない)。 */
export function measureOutcome(ev: Evaluation): MeasureOutcome {
  const result = ev.judge;
  if (!result) return 'fail';
  if (result.short) return 'short';
  return result.passed && ev.burned.length === 0 ? 'pass' : 'fail';
}

/** 見出し行に出す項目。ok は条件を満たしたか(色と ✓/✗ の出し分けに使う)、null は中立。 */
export interface HeadPart {
  text: string;
  ok: boolean | null;
  /** 1 行に入りきらないときの短い表記(ripple の面の「平均 4.05 V✓」など)。なければ text のまま。 */
  short?: string;
  /** 前の測定との比べ(T68)。見出し行の最初の項目の後ろに印を付ける。 */
  trend?: Trend;
}

/** 前の測定との比べ。kind は近づいた / 遠ざかった / ほぼ同じ、from・to は誤差の表記(「12.0%」)。 */
export interface Trend {
  kind: 'better' | 'worse' | 'same';
  from: string;
  to: string;
}

export const TREND_BETTER = 0.9;
export const TREND_WORSE = 1.1;

/** 近さの数。小さいほど目標に近く、1 以下なら合格の範囲。ショートは Infinity。 */
export function closeness(stage: StageDef, result: JudgeResult): number {
  if (result.short) return Infinity;
  const spec = stage.judge;
  if (spec.type === 'answer') return 0; // 測るだけの面(T106)
  if (spec.type === 'logic') return result.error === 0 ? 0 : 1 + result.error; // 合わないマスの割合(T113)
  const e = result.error / spec.tolerance;
  if (spec.type === 'ripple') return Math.max(e, (result.ripple ?? 0) / spec.rippleMaxV);
  return e;
}

/** 近さの変わり方。0.9 倍未満は近づいた、1.1 倍を超えたら遠ざかった。 */
export function trendKind(prev: number, now: number): Trend['kind'] {
  if (!Number.isFinite(prev)) return Number.isFinite(now) ? 'better' : 'same';
  if (now < prev * TREND_BETTER) return 'better';
  if (now > prev * TREND_WORSE) return 'worse';
  return 'same';
}

const errText = (r: JudgeResult): string => (r.short ? 'ショート' : `${(r.error * 100).toFixed(1)}%`);

/** 今の測定が不合格で、前の測定があるときの比べ。なければ null。 */
export function measureTrend(stage: StageDef, prev: Measurement | null, now: Measurement): Trend | null {
  if (measuresOnly(stage)) return null; // 実験室・ブラックボックスは目標がない(T72・T106)
  const a = prev?.evaluation.judge;
  const b = now.evaluation.judge;
  if (!a || !b || measureOutcome(now.evaluation) !== 'fail') return null;
  return { kind: trendKind(closeness(stage, a), closeness(stage, b)), from: errText(a), to: errText(b) };
}

export const TREND_LABEL: Record<Trend['kind'], string> = { better: '↓ 近い', worse: '↑ 遠い', same: '→' };
export const TREND_ARROW: Record<Trend['kind'], string> = { better: '↓', worse: '↑', same: '→' };

export function trendTitle(t: Trend): string {
  return `前回 誤差 ${t.from} → 今回 ${t.to}`;
}

export const HEAD_BEFORE = '▶ 出力 で測定';

/** 測定結果の見出し行の項目。ripple の面は 平均・リップル、oscillation の面は 周波数・振れ幅 の 2 項目、測定点が 2 つ以上の oscillation・waveform の面は測定点ごとの項目、ショートは「ショート」。 */
export function measureHeadParts(stage: StageDef, m: Measurement): HeadPart[] {
  if (measuresOnly(stage)) return labHeadParts(stage, m); // ブラックボックスの面も測った値だけ(T106)
  const outcome = measureOutcome(m.evaluation);
  if (outcome === 'short') return [{ text: 'ショート', ok: false }];
  const result = m.evaluation.judge;
  if (!result) return [];
  const ripple = rippleSummary(stage, getTarget(stage), m.evaluation);
  if (ripple) {
    // 短い表記は目標・上限を省く(目標文と手がかりに出ている)
    const v = (x: number): string => `${Number(x.toPrecision(3))} V`;
    const shorts = [`平均 ${v(ripple.average)}`, `リップル ${v(ripple.ripple)}`];
    return rippleParts(ripple).map((p, i) => ({ ...p, short: `${shorts[i]}${p.ok ? '✓' : '✗'}` }));
  }
  const oscs = oscillationSummaries(stage, getTarget(stage), result);
  const [first, second] = oscs;
  if (first && second) {
    // 測定点が 2 つ以上の面は、測定点ごとに 1 項目(T59)
    return oscs.map((o) => {
      const p = oscillationProbePart(o);
      const mark = p.ok ? '✓' : '✗';
      return { text: `${p.text}${mark}`, short: `${p.short}${mark}`, ok: p.ok };
    });
  }
  if (first) {
    return oscillationParts(first).map((p) => {
      const mark = p.ok ? '✓' : '✗';
      return { text: `${p.text}${mark}`, short: `${p.short}${mark}`, ok: p.ok };
    });
  }
  if (stage.judge.type === 'logic') {
    const cells = result.logic?.flat() ?? [];
    const good = cells.filter((c) => c.ok).length;
    return [{ text: `一致 ${good}/${cells.length}${result.passed ? '✓' : '✗'}`, ok: result.passed }];
  }
  if (stage.judge.type === 'waveform' && result.perProbe.length >= 2) {
    const tol = stage.judge.tolerance;
    return result.perProbe.map((e, k) => {
      const ok = e <= tol;
      const mark = ok ? '✓' : '✗';
      const label = stage.probes[k]?.label ?? `OUT${k + 1}`;
      const pct = `${(e * 100).toFixed(1)}%`;
      return { text: `${label} 誤差 ${pct}${mark}`, short: `${label} ${pct}${mark}`, ok };
    });
  }
  return [{ text: `誤差 ${(result.error * 100).toFixed(1)}%`, ok: result.passed && m.evaluation.burned.length === 0 }];
}

/** 見出し行の項目全体。測定前は案内、盤が変わったあとは先頭に「前回:」を付ける。 */
export function headParts(stage: StageDef, measurement: Measurement | null, status: MeasureStatus, trend: Trend | null = null): HeadPart[] {
  if (!measurement || status === 'none') return [{ text: HEAD_BEFORE, ok: null }];
  const parts = measureHeadParts(stage, measurement);
  const [first, ...rest] = parts;
  if (status === 'fresh' && trend && first && measureOutcome(measurement.evaluation) === 'fail') return [{ ...first, trend }, ...rest];
  if (status === 'stale') return [{ text: '前回:', ok: null }, ...parts.map((p) => ({ ...p, ok: null }))];
  return parts;
}

/** 見出し行の下に出す手がかり。lines は表示する文(「おしい!」は含まない)、close は惜しいか、dim は前回の測定のものか。 */
export interface MeasureHints {
  lines: string[];
  close: boolean;
  dim: boolean;
  /** 前回より近づいたときの 1 行(全文の最後に出す。T68)。 */
  note?: string;
}

export const CLOSE_TEXT = 'おしい!';

/** 不合格の測定(fresh・stale)の手がかり。測定前・合格・ショート・検証エラーでは null。 */
export function measureHints(stage: StageDef, measurement: Measurement | null, status: MeasureStatus, trend: Trend | null = null): MeasureHints | null {
  if (!measurement || status === 'none' || measuresOnly(stage)) return null;
  if (measureOutcome(measurement.evaluation) !== 'fail') return null;
  const d = diagnose(stage, getTarget(stage), measurement.evaluation, measurement.board);
  const burn = measurement.evaluation.burned[0];
  const lines = burn ? [burnText(burn), ...d.messages].slice(0, 2) : d.messages; // 焼けた理由が先頭(T102)
  const close = burn ? false : d.close;
  if (lines.length === 0 && !close) return null;
  const hints: MeasureHints = { lines, close, dim: status === 'stale' };
  if (status === 'fresh' && trend?.kind === 'better') hints.note = `前回より近づきました(誤差 ${trend.from} → ${trend.to})`;
  return hints;
}

/** 掃引の進み具合(0〜1)。経過時間 / 全体の時間。 */
export function sweepProgress(elapsedMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return 1;
  return Math.min(1, Math.max(0, elapsedMs / durationMs));
}
