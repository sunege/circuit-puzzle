import { bodyPositions, terminalPositions, validateBoard } from '../board/model';
import type { JudgeSpec, Target } from '../judge/judge';
import { getTarget } from './target';
import { checkFault } from './fault';
import { checkBlackBox } from './blackBox';
import { checkFixtures } from './validateFixtures';
import { ALLOWED_DT_S, constraintsOf, isTimingLocked, MAX_STAGE_STEPS } from './types';
import type { StageDef } from './types';
import { kitMisfits } from './kit';
import { fail } from './validateParse';

/** 短い目標(brief)の字数の上限。狭い画面の 2 行に収まる長さ */
export const BRIEF_MAX = 40;

export function checkConsistency(stage: StageDef): void {
  const { cols, rows } = stage.board;
  const inside = (x: number, y: number): boolean => x >= 0 && x < cols && y >= 0 && y < rows;
  const where = `ステージ ${stage.id}`;

  if (stage.brief !== undefined && [...stage.brief].length > BRIEF_MAX) fail('brief', `は ${BRIEF_MAX} 字まで`);
  // 面の番号は並びで変わるので、文に「面 N」と書かない(T73。題名で言い換える)
  const texts: [string, string][] = [['goal', stage.goal], ...stage.hints.map((t, i): [string, string] => [`hints[${i}]`, t])];
  if (stage.brief !== undefined) texts.push(['brief', stage.brief]);
  for (const [path, text] of texts) {
    if (/(?:面|ステージ) ?[0-9]/.test(text)) fail(path, 'に「ステージ N」と書けません(題名で言い換える)');
  }
  if (stage.durationS <= 0) fail('durationS', 'は正でなければなりません');
  if (stage.lab || stage.custom) {
    // 実験室(T91)・自作の問題(T108): 観測時間に合わせて刻みが変わるので、候補ではなく範囲で確かめる
    const [minDt, maxSteps] = stage.lab ? [2e-7, 100000] : [1e-6, 20000]; // 実験室は回路例の刻み(2e-7 など)も受ける(T242)
    if (stage.dtS !== undefined && !(stage.dtS >= minDt && Math.round(stage.durationS / stage.dtS) <= maxSteps)) {
      fail('dtS', `は ${minDt} 以上で、ステップ数(durationS / dtS)が ${maxSteps} 以下でなければなりません`);
    }
  } else {
    if (stage.dtS !== undefined && !ALLOWED_DT_S.includes(stage.dtS)) fail('dtS', 'は 1e-3・5e-4・2e-4・1e-4・4e-5・2e-5・1e-5・1e-6・2e-7 のどれかでなければなりません');
    if (Math.round(stage.durationS / (stage.dtS ?? 1e-3)) > MAX_STAGE_STEPS) fail('durationS', `はステップ数(durationS / dtS)が ${MAX_STAGE_STEPS} 以下でなければなりません`);
  }
  if (stage.soundScaleV !== undefined) {
    if (!stage.sound) fail('soundScaleV', 'は音のステージ(sound)にだけ付けられます');
    if (!(stage.soundScaleV > 0) || !Number.isFinite(stage.soundScaleV)) fail('soundScaleV', 'は正の有限の数でなければなりません');
  }
  if (stage.inputSource !== undefined) {
    if (!stage.sound) fail('inputSource', 'は音のステージ(sound)にだけ付けられます');
    if (stage.fixedParts.find((p) => p.id === stage.inputSource)?.type !== 'acSource') fail('inputSource', 'は固定の信号源(acSource)の id でなければなりません');
  }
  const fromS = stage.judge.fromS;
  if (fromS !== undefined && !(fromS >= 0 && fromS < stage.durationS)) fail('judge.fromS', 'は 0 以上 durationS 未満でなければなりません');
  if (stage.probes.length === 0) fail('probes', 'は 1 つ以上必要です');
  if (stage.judge.type === 'logic') checkLogicShape(stage, stage.judge, fail);
  if (stage.judge.type === 'ripple' && stage.probes.length !== 1) fail('probes', 'は ripple のステージでは 1 つだけです');

  if (stage.ground.y >= rows) fail('ground.y', 'がボードの外です');
  if (stage.markers.some((m) => m.label === 'GND')) fail('markers', 'に GND を書いてはいけません(ground のレールが GND です)');
  const labels = new Set<string>();
  for (const m of stage.markers) {
    if (labels.has(m.label)) fail('markers', `のラベル ${m.label} が重複しています`);
    labels.add(m.label);
    if (!inside(m.x, m.y)) fail('markers', `の ${m.label} がボードの外です`);
    if (m.y === stage.ground.y) fail('markers', `の ${m.label} が GND レールの上にあります`);
  }

  const fixedIds = new Set<string>();
  for (const p of stage.fixedParts) {
    if (!p.fixed) fail('fixedParts', `の ${p.id} に fixed: true がありません`);
    if (fixedIds.has(p.id)) fail('fixedParts', `の id ${p.id} が重複しています`);
    fixedIds.add(p.id);
    if (terminalPositions(p).some((t) => !inside(t.x, t.y))) fail('fixedParts', `の ${p.id} がボードの外にはみ出しています`);
    if (bodyPositions(p).some((b) => b.y === stage.ground.y)) fail('fixedParts', `の ${p.id} の本体が GND レールの上にあります`);
  }

  checkFixtures(stage, fail);
  checkFault(stage, fail);
  checkBlackBox(stage, fail);

  for (const p of stage.probes) {
    if (p.kind === 'voltage') {
      if (!labels.has(p.marker)) fail('probes', `のマーカー ${p.marker} が markers にありません`);
    } else {
      const target = stage.fixedParts.find((f) => f.id === p.fixedPartId);
      if (!target || target.type !== 'ammeter') fail('probes', `の ${p.fixedPartId} は固定の電流計ではありません`);
    }
  }

  for (const p of stage.reference.parts) {
    if (p.fixed || fixedIds.has(p.id)) fail('reference', `に固定部品 ${p.id} を入れてはいけません`);
  }
  if (isTimingLocked(stage) && stage.reference.parts.some((p) => p.timing !== undefined)) {
    fail('reference', 'は、スイッチの時刻が決まっているステージ(switchEvents があるステージ)では timing を持てません');
  }
  if (stage.kit) {
    const over = kitMisfits(stage.kit, stage.reference);
    if (over.length > 0) throw new Error(`${where}の想定解が部品セットに収まりません: ${over.join(', ')}`);
  }
  const issues = validateBoard(stage.reference, constraintsOf(stage));
  if (issues.length > 0) throw new Error(`${where}の想定解が不正です: ${issues.join(' / ')}`);

  if (stage.judge.type === 'oscillation') checkOscillation(stage, stage.judge);
}

/** logic の面(T113): 行が 1 個以上、in・out の長さがそろい、atS が観測時間の中。想定解の出力が out と合うかは面のテストで確かめる。 */
function checkLogicShape(stage: StageDef, spec: Extract<JudgeSpec, { type: 'logic' }>, fail: (path: string, msg: string) => never): void {
  if (spec.inputs.length === 0) fail('judge.inputs', 'は 1 つ以上必要です');
  if (spec.rows.length === 0) fail('judge.rows', 'は 1 行以上必要です');
  spec.rows.forEach((r, i) => {
    if (r.in.length !== spec.inputs.length) fail(`judge.rows[${i}].in`, 'の長さが inputs と違います');
    if (r.out.length !== stage.probes.length) fail(`judge.rows[${i}].out`, 'の長さが probes と違います');
    if (!(r.atS >= 0 && r.atS <= stage.durationS)) fail(`judge.rows[${i}].atS`, 'は 0 以上 durationS 以下でなければなりません');
  });
}

/** oscillation の面: 想定解が判定区間(fromS〜終わり)に 2 周期以上発振していること。 */
function checkOscillation(stage: StageDef, spec: Extract<JudgeSpec, { type: 'oscillation' }>): void {
  const where = `ステージ ${stage.id}`;
  let goals: NonNullable<Target['oscillation']>;
  try {
    goals = getTarget(stage).oscillation ?? [];
  } catch (e) {
    throw new Error(`${where}の想定解が不正です: ${e instanceof Error ? e.message : String(e)}`);
  }
  const window = stage.durationS - spec.fromS;
  goals.forEach((o, k) => {
    if (o.hz * window < 2) {
      throw new Error(`${where}の想定解が不正です: プローブ ${k} は判定区間に ${(o.hz * window).toFixed(2)} 周期しかありません(2 周期以上必要)`);
    }
  });
}
