// 解説を書くときの数値の確かめ(T344)。開発時の __cp.explainTry とテストだけが使う(本番のビルドには入らない)。
import type { Marker } from '../board/model';
import { nearestStepIndex, precisionLimit } from '../judge/judge';
import type { JudgeResult } from '../judge/judge';
import { getStage } from '../stages';
import { evaluateBoard } from '../stages/evaluate';
import { stageMarkers } from '../stages/types';
import { explainStage } from './explain';
import { figureBoard, fixedWireIds } from './figure';
import { withPoints } from './validateExplain';
import { simSeries } from './wave';

export interface ExplainChange {
  /** 外す部品の id(固定部品は外せない) */
  remove?: string[];
  /** 部品の id → 値(面の部品セットにある値だけ) */
  set?: Record<string, number>;
  /** 外す配線の id(固定の配線は外せない) */
  removeWires?: string[];
  /** 名前を付けて測る点(解説の `points` と同じ) */
  points?: Marker[];
  /** 最大・最小・平均を見る範囲 [s](省くと始めから終わりまで) */
  fromS?: number;
  toS?: number;
  /** この時刻 [s] の値も返す */
  atS?: number[];
}

export interface TrySeries {
  label: string;
  unit: 'V' | 'A';
  max: number;
  min: number;
  mean: number;
  /** 範囲の最後の値 */
  last: number;
  /** `atS` と同じ並びの、いちばん近いステップの値 */
  at?: { t: number; value: number }[];
}

export interface ExplainTryResult {
  /** 測定点と印(GND を除く)。盤が不正で計算できなければ空 */
  series: TrySeries[];
  /** 本物の判定(fromS・toS に関係なく、面の決まりどおり)。計算できなければ null */
  judge: { passed: boolean; error: number; precisionLimit: number; stars: JudgeResult['stars'] } | null;
  /** 盤の不正・回路につながっていない点・ショート・焼けた部品・熱い部品 */
  warnings: string[];
}

function checkIds(ids: readonly string[], known: ReadonlySet<string>, fixed: ReadonlySet<string>, what: string): void {
  for (const id of ids) {
    if (!known.has(id)) throw new Error(`explainTry: ${what} ${id} が想定解にありません`);
    if (fixed.has(id)) throw new Error(`explainTry: ${what} ${id} は固定なので外せません(計算で足し戻されます)`);
  }
}

/** 想定解に変更を加えて計算し、測定点・印ごとの数値と、本物の判定の結果を返す。 */
export function explainTry(stageId: number, change: ExplainChange = {}): ExplainTryResult {
  const base = explainStage(stageId) ?? getStage(stageId);
  const names = new Set(stageMarkers(base).map((m) => m.label));
  for (const p of change.points ?? []) if (names.has(p.label)) throw new Error(`explainTry: 点の名前「${p.label}」はもうあります`);
  const stage = withPoints(base, change.points);
  const ref = figureBoard(stage, { kind: 'circuit', stage: stageId, show: 'reference' });
  const fixedParts = new Set(stage.fixedParts.map((p) => p.id));
  checkIds(change.remove ?? [], new Set(ref.parts.map((p) => p.id)), fixedParts, '部品');
  checkIds(Object.keys(change.set ?? {}), new Set(ref.parts.map((p) => p.id)), new Set(), '部品');
  checkIds(change.removeWires ?? [], new Set(ref.wires.map((w) => w.id)), fixedWireIds(stage), '配線');

  const { remove, set, removeWires } = change;
  const ev = evaluateBoard(stage, figureBoard(stage, { kind: 'circuit', stage: stageId, show: 'reference', remove, set, removeWires }));
  const { sim, judge } = ev;
  if (!sim || !judge) return { series: [], judge: null, warnings: ev.issues };

  const warnings: string[] = [];
  const from = nearestStepIndex(sim.times, change.fromS ?? 0);
  const to = nearestStepIndex(sim.times, change.toS ?? stage.durationS);
  if (to < from) throw new Error('explainTry: toS は fromS 以上でなければなりません');
  const labels = new Set([...ev.probeLabels, ...stage.markers.map((m) => m.label).filter((l) => l !== 'GND')]);
  const series: TrySeries[] = [];
  for (const label of labels) {
    let found: ReturnType<typeof simSeries>;
    try {
      found = simSeries(stage, ev, sim, label);
    } catch {
      warnings.push(`${label} は回路につながっていません`);
      continue;
    }
    const { kind, values } = found;
    let max = -Infinity;
    let min = Infinity;
    let sum = 0;
    for (let i = from; i <= to; i++) {
      const v = values[i] ?? 0;
      max = Math.max(max, v);
      min = Math.min(min, v);
      sum += v;
    }
    const at = change.atS?.map((s) => {
      const i = nearestStepIndex(sim.times, s);
      return { t: sim.times[i] ?? 0, value: values[i] ?? 0 };
    });
    series.push({ label, unit: kind === 'current' ? 'A' : 'V', max, min, mean: sum / (to - from + 1), last: values[to] ?? 0, ...(at ? { at } : {}) });
  }
  if (judge.short) warnings.push('ショートしています');
  for (const b of ev.burned) warnings.push(`${b.partId} が焼けます`);
  for (const h of ev.hot) warnings.push(`${h.partId} が熱くなります`);
  return { series, judge: { passed: judge.passed, error: judge.error, precisionLimit: precisionLimit(stage.judge), stars: judge.stars }, warnings };
}
