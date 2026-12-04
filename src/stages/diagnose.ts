import { errorDenominator, LOGIC_HIGH_V, LOGIC_LOW_V, windowStartIndex } from '../judge/judge';
import type { Target } from '../judge/judge';
import { openTerminals } from '../board/layout';
import type { BoardState } from '../board/model';
import { readProbe, sampleUniform } from '../sim/probe';
import { formatQuantity } from '../ui/format';
import type { Evaluation } from './evaluate';
import { stageMarkers, withStageFixtures } from './types';
import type { StageDef } from './types';

/** 測定が外れたときの手がかり。messages は最大 2 件(優先順)。close = 惜しい(誤差が許容の 2 倍以内)。 */
export interface Diagnosis {
  messages: string[];
  close: boolean;
}

const EMPTY: Diagnosis = { messages: [], close: false };
const MAX_MESSAGES = 2;
const FLAT_RATIO = 0.1; // 出力の振り幅が目標の 10% 未満なら「変化しない」
const TIMING_RATIO = 0.05; // 立ち上がりのずれが観測時間の 5% を超えたら「速い/遅い」
const CLOSE_FACTOR = 2;

interface Candidate {
  rank: number; // 小さいほど優先
  text: string;
}

/** 目標の最初の値から最も離れた値と、その中間(基準の高さ)。 */
function referenceLevel(target: ArrayLike<number>): { level: number; dir: 1 | -1 } {
  const first = target[0];
  let far = first;
  for (let i = 1; i < target.length; i++) if (Math.abs(target[i] - first) > Math.abs(far - first)) far = target[i];
  return { level: (first + far) / 2, dir: far >= first ? 1 : -1 };
}

/** dir 方向に基準の高さへ最初に届いた時刻(サンプル番号。線形補間)。届かなければ null。 */
function crossingIndex(series: ArrayLike<number>, level: number, dir: 1 | -1): number | null {
  for (let i = 0; i < series.length; i++) {
    if (dir * (series[i] - level) < 0) continue;
    if (i === 0) return 0;
    const a = series[i - 1] - level;
    const b = series[i] - level;
    return b === a ? i : i - 1 + (0 - a) / (b - a);
  }
  return null;
}

function mean(a: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i];
  return a.length > 0 ? sum / a.length : 0;
}

function span(a: ArrayLike<number>): number {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < a.length; i++) {
    if (a[i] < min) min = a[i];
    if (a[i] > max) max = a[i];
  }
  return a.length > 0 ? max - min : 0;
}

function diagnoseWaveform(
  stage: StageDef,
  target: Target,
  ev: Evaluation,
  spec: Extract<StageDef['judge'], { type: 'waveform' }>,
): { candidates: Candidate[]; close: boolean } {
  const sim = ev.sim;
  const result = ev.judge;
  if (!sim || !result) return { candidates: [], close: false };
  const { tolerance } = spec;
  const candidates: Candidate[] = [];
  const many = ev.probes.length > 1;

  ev.probes.forEach((probe, k) => {
    const fullGoal = target.samples[k];
    if (!fullGoal) return;
    const total = fullGoal.length;
    // 判定区間(fromS 以降)の点だけで考える
    const from = windowStartIndex(total, stage.durationS, spec.fromS);
    const step = total > 1 ? stage.durationS / (total - 1) : 0;
    const windowS = stage.durationS - from * step;
    const goal = fullGoal.subarray(from);
    const n = goal.length;
    const out = sampleUniform(sim.times, readProbe(sim, probe), total).subarray(from);
    const subject = many ? (stage.probes[k]?.label ?? `出力${k + 1}`) : '出力';
    const unit = probe.kind === 'current' ? 'mA' : 'V';
    const { fromSpan, span: goalSpan, denom } = errorDenominator(goal);

    // 1. 変化しない
    if (fromSpan && goalSpan > 0 && span(out) < FLAT_RATIO * goalSpan) {
      candidates.push({ rank: 1, text: `${subject}がほとんど変化していません` });
    }

    // 2. 高い/低い(平均の差が許容幅を超える)
    const diffs = new Float64Array(n);
    for (let i = 0; i < n; i++) diffs[i] = out[i] - goal[i];
    const d = mean(diffs);
    if (Math.abs(d) > tolerance * denom) {
      candidates.push({
        rank: 2,
        text: `${subject}が目標より平均 ${formatQuantity(Math.abs(d), unit)} ${d > 0 ? '高い' : '低い'}`,
      });
    }

    // 3. 速い/遅い(変化する目標だけ)
    if (fromSpan && goalSpan > 0 && n > 1) {
      const { level, dir } = referenceLevel(goal);
      const tGoal = crossingIndex(goal, level, dir);
      const tOut = crossingIndex(out, level, dir);
      if (tGoal !== null) {
        if (tOut === null) {
          candidates.push({ rank: 3, text: `${subject}が目標の高さまで届いていません` });
        } else {
          const dt = (tOut - tGoal) * step;
          if (Math.abs(dt) > TIMING_RATIO * windowS) {
            const sec = Number(Math.abs(dt).toPrecision(2));
            candidates.push({ rank: 3, text: `変化が目標より約 ${sec} 秒${dt > 0 ? '遅い' : '速い'}` });
          }
        }
      }
    }
  });

  return { candidates, close: result.error <= CLOSE_FACTOR * tolerance };
}

function diagnoseRipple(
  target: Target,
  ev: Evaluation,
  spec: Extract<StageDef['judge'], { type: 'ripple' }>,
): { candidates: Candidate[]; close: boolean } {
  const result = ev.judge;
  if (!result || result.average === undefined || result.ripple === undefined || target.average === undefined) {
    return { candidates: [], close: false };
  }
  const candidates: Candidate[] = [];
  if (result.error > spec.tolerance) {
    const d = result.average - target.average;
    candidates.push({ rank: 1, text: `平均が目標より ${formatQuantity(Math.abs(d), 'V')} ${d > 0 ? '高い' : '低い'}` });
  }
  if (result.ripple > spec.rippleMaxV) {
    const ratio = result.ripple / spec.rippleMaxV;
    candidates.push({ rank: 2, text: `リップルが上限の ${ratio < 1.1 ? ratio.toFixed(2) : ratio.toFixed(1)} 倍です` });
  }
  const close = result.error <= CLOSE_FACTOR * spec.tolerance && result.ripple <= CLOSE_FACTOR * spec.rippleMaxV;
  return { candidates, close };
}

function diagnoseOscillation(
  stage: StageDef,
  target: Target,
  ev: Evaluation,
  spec: Extract<StageDef['judge'], { type: 'oscillation' }>,
): { candidates: Candidate[]; close: boolean } {
  const result = ev.judge;
  const stats = result?.oscillation;
  const goals = target.oscillation;
  if (!result || !stats || !goals) return { candidates: [], close: false };
  const candidates: Candidate[] = [];
  const many = ev.probes.length > 1;
  stats.forEach((st, k) => {
    const goal = goals[k];
    if (!goal) return;
    const prefix = many ? `${stage.probes[k]?.label ?? `出力${k + 1}`}: ` : '';
    const unit = ev.probes[k]?.kind === 'current' ? 'mA' : 'V';
    if (st.hz === null) {
      candidates.push({ rank: 1, text: `${prefix}発振していません` });
      return;
    }
    const fErr = (st.hz - goal.hz) / goal.hz;
    if (Math.abs(fErr) > spec.tolerance) {
      candidates.push({ rank: 2, text: `${prefix}周波数が ${Math.round(Math.abs(fErr) * 100)}% ${fErr > 0 ? '高い' : '低い'}` });
    }
    const dpp = st.pp - goal.pp;
    if (Math.abs(dpp) > spec.tolerance * Math.abs(goal.pp)) {
      candidates.push({ rank: 3, text: `${prefix}振れ幅が ${formatQuantity(Math.abs(dpp), unit)} ${dpp > 0 ? '大きい' : '小さい'}` });
    }
  });
  return { candidates, close: result.error <= CLOSE_FACTOR * spec.tolerance };
}

/** 論理の面(T113): 合わない最初の行を「A=1, B=0 のとき OUT が 0.70 V(1 のはず。3.5 V 以上で 1)」の形で。 */
function diagnoseLogic(
  stage: StageDef,
  ev: Evaluation,
  spec: Extract<StageDef['judge'], { type: 'logic' }>,
): { candidates: Candidate[]; close: boolean } {
  const cells = ev.judge?.logic;
  if (!cells) return { candidates: [], close: false };
  const r = cells.findIndex((row) => row.some((c) => !c.ok));
  if (r < 0) return { candidates: [], close: false };
  const row = spec.rows[r];
  const cond = spec.inputs.map((name, i) => `${name}=${row.in[i]}`).join(', ');
  const candidates: Candidate[] = [];
  cells[r].forEach((c, k) => {
    if (c.ok) return;
    const label = ev.probeLabels[k] ?? stage.probes[k]?.label ?? `OUT${k + 1}`;
    const v = `${c.v.toFixed(2)} V`;
    const why =
      c.bit === null
        ? `${LOGIC_LOW_V}〜${LOGIC_HIGH_V} V の間で 0 か 1 か決まりません`
        : row.out[k] === 1
          ? `1 のはず。${LOGIC_HIGH_V} V 以上で 1`
          : `0 のはず。${LOGIC_LOW_V} V 以下で 0`;
    candidates.push({ rank: 1, text: `${cond} のとき ${label} が ${v}(${why})` });
  });
  return { candidates, close: false };
}

/**
 * 不合格の測定結果から、直す向きの手がかりを作る。
 * 検証エラー・判定なし・合格・ショートのときは空(close も false)。
 * board(測定した盤面)を渡すと、つながっていない端子があれば手がかりの先頭にその数を入れる(T69)。
 */
export function diagnose(stage: StageDef, target: Target, evaluation: Evaluation, board?: BoardState): Diagnosis {
  const result = evaluation.judge;
  if (evaluation.issues.length > 0 || !result || result.passed || result.short) return EMPTY;
  const spec = stage.judge;
  if (spec.type === 'answer') return EMPTY; // ブラックボックスの面は目標がない(T106)
  // キャリアのある面(T219): 手がかりの文はまだない。近いかどうかだけ
  if (spec.type === 'envelope') return { messages: [], close: result.error <= CLOSE_FACTOR * spec.tolerance };
  const { candidates, close } =
    spec.type === 'waveform'
      ? diagnoseWaveform(stage, target, evaluation, spec)
      : spec.type === 'ripple'
        ? diagnoseRipple(target, evaluation, spec)
        : spec.type === 'logic'
          ? diagnoseLogic(stage, evaluation, spec)
          : diagnoseOscillation(stage, target, evaluation, spec);
  candidates.sort((a, b) => a.rank - b.rank);
  const messages = candidates.slice(0, MAX_MESSAGES).map((c) => c.text);
  const open = board ? openTerminals(withStageFixtures(stage, board), stageMarkers(stage, board)).length : 0;
  if (open > 0) return { messages: [`つながっていない端子が ${open} か所あります(黄色の輪)`, ...messages.slice(0, MAX_MESSAGES - 1)], close };
  return { messages, close };
}
