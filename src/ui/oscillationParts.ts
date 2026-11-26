// 発振の判定(T49)の「周波数」「振れ幅」の表示。見出し行(measure.ts)と結果シート(result.ts)が使う。
import type { JudgeResult, Target } from '../judge/judge';
import type { StageDef } from '../stages/types';

export interface OscillationSummary {
  /** プローブの名前(「OUT1」)。 */
  label: string;
  /** そのプローブの誤差(周波数・振れ幅の相対誤差の最大)。 */
  error: number;
  /** プレイヤーの周波数(Hz)。発振していなければ null。 */
  hz: number | null;
  targetHz: number;
  /** 振れ幅(表示の単位。電流プローブは mA)。 */
  pp: number;
  targetPp: number;
  unit: 'V' | 'mA';
  hzOk: boolean;
  ppOk: boolean;
}

/** 有効数字 3 桁(「2.00」「18.0」「123」)。100 以上は整数で出す。 */
export function sig3(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  return Math.abs(x) >= 100 ? x.toFixed(0) : x.toPrecision(3);
}

/**
 * oscillation の面の表示用の値をプローブごとに返す(T59)。
 * oscillation でない面・判定がない・目標がないときは空の配列。
 */
export function oscillationSummaries(stage: StageDef, target: Target, result: JudgeResult | null): OscillationSummary[] {
  const spec = stage.judge;
  if (spec.type !== 'oscillation' || !result?.oscillation || !target.oscillation) return [];
  const out: OscillationSummary[] = [];
  for (let k = 0; k < result.oscillation.length; k++) {
    const st = result.oscillation[k];
    const goal = target.oscillation[k];
    if (!st || !goal) continue;
    const current = stage.probes[k]?.kind === 'current';
    const scale = current ? 1000 : 1;
    const rel = (x: number, g: number): number => (g === 0 ? Math.abs(x) : Math.abs(x - g) / Math.abs(g));
    out.push({
      label: stage.probes[k]?.label ?? `OUT${k + 1}`,
      hz: st.hz,
      targetHz: goal.hz,
      pp: st.pp * scale,
      targetPp: goal.pp * scale,
      unit: current ? 'mA' : 'V',
      hzOk: st.hz !== null && rel(st.hz, goal.hz) <= spec.tolerance,
      ppOk: st.hz !== null && rel(st.pp, goal.pp) <= spec.tolerance,
      error: result.perProbe[k] ?? 0,
    });
  }
  return out;
}

/** oscillation の面の表示用の値。プローブが複数なら誤差の最も大きいプローブを出す(1 つの面の表示用)。なければ null。 */
export function oscillationSummary(stage: StageDef, target: Target, result: JudgeResult | null): OscillationSummary | null {
  const all = oscillationSummaries(stage, target, result);
  let worst: OscillationSummary | null = null;
  for (const o of all) if (!worst || o.error > worst.error) worst = o;
  return worst;
}

/** プローブごとの 1 項目「OUT1 2.27 Hz・18.0 V」(見出し行用。short は「OUT1」)。ok は周波数・振れ幅の両方が合ったか。 */
export function oscillationProbePart(o: OscillationSummary): { text: string; short: string; ok: boolean } {
  const hz = o.hz === null ? '発振なし' : `${sig3(o.hz)} Hz`;
  const text = o.hz === null ? `${o.label} ${hz}` : `${o.label} ${hz}・${sig3(o.pp)} ${o.unit}`;
  return { text, short: o.label, ok: o.hzOk && o.ppOk };
}

/** 結果シートのプローブごとの 1 行「OUT1 周波数 2.27 Hz(目標 2.27)・振れ幅 18.0 V(目標 18.0)」。 */
export function oscillationProbeLine(o: OscillationSummary): string {
  const [hz, pp] = oscillationParts(o);
  return `${o.label} ${hz?.text ?? ''}・${pp?.text ?? ''}`;
}

/** 「周波数 2.03 Hz(目標 2.00)」「振れ幅 18.0 V(目標 18.0)」の 2 項目(✓/✗ なし)。short は目標を省いた表記。 */
export function oscillationParts(o: OscillationSummary): { text: string; short: string; ok: boolean }[] {
  const hz = o.hz === null ? '発振なし' : `${sig3(o.hz)} Hz`;
  const pp = `${sig3(o.pp)} ${o.unit}`;
  return [
    { text: `周波数 ${hz}(目標 ${sig3(o.targetHz)})`, short: `周波数 ${hz}`, ok: o.hzOk },
    { text: `振れ幅 ${pp}(目標 ${sig3(o.targetPp)})`, short: `振れ幅 ${pp}`, ok: o.ppOk },
  ];
}
