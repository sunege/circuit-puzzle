import { PART_TYPES } from '../board/catalog';
import { parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { bodyPositions, isValuedType, terminalPositions, timingProblem, validateBoard } from '../board/model';
import type { BoardState, GridPoint, Marker, PartType, PlacedPart, Rot, StageProbe, SwitchTiming, Wire } from '../board/model';
import type { JudgeSpec, Target } from '../judge/judge';
import { readSourceParams } from '../sim/source';
import type { SpdtEvent, SwitchEvent } from '../sim/types';
import { getTarget } from './target';
import { checkFault } from './fault';
import { checkBlackBox } from './blackBox';
import { checkFixtures } from './validateFixtures';
import { ALLOWED_DT_S, constraintsOf, isTimingLocked } from './types';
import type { BlackBoxChoice, BlackBoxDef, FaultDef, SlotDef, StageDef } from './types';

type Obj = Record<string, unknown>;

function fail(path: string, msg: string): never {
  throw new Error(`ステージ定義が不正です: ${path} ${msg}`);
}

function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'はオブジェクトでなければなりません');
  return v as Obj;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'は配列でなければなりません');
  return v as unknown[];
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v === '') fail(path, 'は空でない文字列でなければなりません');
  return v as string;
}

function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'は有限の数でなければなりません');
  return v as number;
}

function int(v: unknown, path: string, min: number): number {
  const n = num(v, path);
  if (!Number.isInteger(n) || n < min) fail(path, `は ${min} 以上の整数でなければなりません`);
  return n;
}

function partType(v: unknown, path: string): PartType {
  if (typeof v !== 'string' || !PART_TYPES.includes(v as PartType)) fail(path, 'は部品の種類でなければなりません');
  return v as PartType;
}

function point(v: unknown, path: string): GridPoint {
  const o = obj(v, path);
  return { x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0) };
}

function part(v: unknown, path: string): PlacedPart {
  const o = obj(v, path);
  const rot = num(o.rot, `${path}.rot`);
  if (![0, 90, 180, 270].includes(rot)) fail(`${path}.rot`, 'は 0/90/180/270 のどれかでなければなりません');
  const p: PlacedPart = {
    id: str(o.id, `${path}.id`),
    type: partType(o.type, `${path}.type`),
    x: int(o.x, `${path}.x`, 0),
    y: int(o.y, `${path}.y`, 0),
    rot: rot as Rot,
  };
  if (o.value !== undefined) p.value = num(o.value, `${path}.value`);
  if (o.setting !== undefined) p.setting = num(o.setting, `${path}.setting`); // 範囲は validateBoard が確かめる
  if (o.params !== undefined) p.params = readSourceParams(o.params, `${path}.params`, fail);
  if (o.timing !== undefined) {
    const problem = timingProblem(o.timing);
    if (problem) fail(`${path}.timing`, `が不正です: ${problem}`);
    const t = o.timing as SwitchTiming;
    p.timing = { start: t.start, flips: [...t.flips] };
  }
  if (o.fixed !== undefined) {
    if (typeof o.fixed !== 'boolean') fail(`${path}.fixed`, 'は真偽値でなければなりません');
    p.fixed = o.fixed as boolean;
  }
  return p;
}

function wire(v: unknown, path: string): Wire {
  const o = obj(v, path);
  return { id: str(o.id, `${path}.id`), from: point(o.from, `${path}.from`), to: point(o.to, `${path}.to`) };
}

function slot(v: unknown, path: string): SlotDef {
  const o = obj(v, path);
  const rot = num(o.rot, `${path}.rot`);
  if (![0, 90, 180, 270].includes(rot)) fail(`${path}.rot`, 'は 0/90/180/270 のどれかでなければなりません');
  return { type: partType(o.type, `${path}.type`), x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0), rot: rot as Rot };
}

function bits(v: unknown, path: string): (0 | 1)[] {
  return arr(v, path).map((x, i) => {
    if (x !== 0 && x !== 1) return fail(`${path}[${i}]`, 'は 0 か 1 でなければなりません');
    return x;
  });
}

function logicSpec(o: Record<string, unknown>, path: string): JudgeSpec {
  const inputs = arr(o.inputs, `${path}.inputs`).map((x, i) => str(x, `${path}.inputs[${i}]`));
  const rows = arr(o.rows, `${path}.rows`).map((r, i) => {
    const ro = obj(r, `${path}.rows[${i}]`);
    return { atS: num(ro.atS, `${path}.rows[${i}].atS`), in: bits(ro.in, `${path}.rows[${i}].in`), out: bits(ro.out, `${path}.rows[${i}].out`) };
  });
  return { type: 'logic', inputs, rows };
}

function judgeSpec(v: unknown, path: string): JudgeSpec {
  const o = obj(v, path);
  if (o.type === 'waveform') {
    const spec: JudgeSpec = { type: 'waveform', tolerance: num(o.tolerance, `${path}.tolerance`) };
    if (o.fromS !== undefined) spec.fromS = num(o.fromS, `${path}.fromS`);
    return spec;
  }
  if (o.type === 'oscillation') {
    return { type: 'oscillation', fromS: num(o.fromS, `${path}.fromS`), tolerance: num(o.tolerance, `${path}.tolerance`) };
  }
  if (o.type === 'ripple') {
    return {
      type: 'ripple',
      fromS: num(o.fromS, `${path}.fromS`),
      tolerance: num(o.tolerance, `${path}.tolerance`),
      rippleMaxV: num(o.rippleMaxV, `${path}.rippleMaxV`),
    };
  }
  if (o.type === 'answer') return { type: 'answer' }; // ブラックボックスの面(T106)
  if (o.type === 'logic') return logicSpec(o, path);
  return fail(`${path}.type`, 'は waveform・ripple・oscillation・answer・logic のどれかでなければなりません');
}

function marker(v: unknown, path: string): Marker {
  const o = obj(v, path);
  return { label: str(o.label, `${path}.label`), x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0) };
}

function probe(v: unknown, path: string): StageProbe {
  const o = obj(v, path);
  if (o.kind === 'voltage') return { kind: 'voltage', marker: str(o.marker, `${path}.marker`), label: str(o.label, `${path}.label`) };
  if (o.kind === 'current') {
    return { kind: 'current', fixedPartId: str(o.fixedPartId, `${path}.fixedPartId`), label: str(o.label, `${path}.label`) };
  }
  return fail(`${path}.kind`, 'は voltage か current でなければなりません');
}

function counts(v: unknown, path: string): Partial<Record<PartType, number>> {
  const o = obj(v, path);
  const out: Partial<Record<PartType, number>> = {};
  for (const [k, n] of Object.entries(o)) out[partType(k, `${path}.${k}`)] = int(n, `${path}.${k}`, 0);
  return out;
}

function itemCounts(v: unknown, path: string): Record<ItemKey, number> {
  const o = obj(v, path);
  const out: Record<ItemKey, number> = {};
  for (const [k, n] of Object.entries(o)) {
    if (!parseItemKey(k)) fail(`${path}.${k}`, 'は品物のキー(resistor:1000、switch など)でなければなりません');
    out[k] = int(n, `${path}.${k}`, 0);
  }
  return out;
}

function board(v: unknown, path: string): BoardState {
  const o = obj(v, path);
  const out: BoardState = {
    parts: arr(o.parts, `${path}.parts`).map((p, i) => part(p, `${path}.parts[${i}]`)),
    wires: arr(o.wires, `${path}.wires`).map((w, i) => wire(w, `${path}.wires[${i}]`)),
  };
  // 新品に交換した固定部品(故障の面の想定解。T104)
  if (o.repaired !== undefined) out.repaired = arr(o.repaired, `${path}.repaired`).map((x, i) => str(x, `${path}.repaired[${i}]`));
  return out;
}

function fault(v: unknown, path: string): FaultDef {
  const o = obj(v, path);
  if (o.mode !== 'open' && o.mode !== 'short' && o.mode !== 'value') fail(`${path}.mode`, 'は open・short・value のどれかでなければなりません');
  const f: FaultDef = { partId: str(o.partId, `${path}.partId`), mode: o.mode as FaultDef['mode'] };
  if (o.value !== undefined) f.value = num(o.value, `${path}.value`);
  return f;
}

function blackBox(v: unknown, path: string): BlackBoxDef {
  const o = obj(v, path);
  const choices = arr(o.choices, `${path}.choices`).map((c, i): BlackBoxChoice => {
    const q = obj(c, `${path}.choices[${i}]`);
    const out: BlackBoxChoice = { label: str(q.label, `${path}.choices[${i}].label`) };
    if (q.correct !== undefined) {
      if (q.correct !== true) fail(`${path}.choices[${i}].correct`, 'は省略か true でなければなりません');
      out.correct = true;
    }
    return out;
  });
  const box: BlackBoxDef = {
    x: int(o.x, `${path}.x`, 0),
    y: int(o.y, `${path}.y`, 0),
    w: int(o.w, `${path}.w`, 1),
    h: int(o.h, `${path}.h`, 1),
    terminals: arr(o.terminals, `${path}.terminals`).map((t, i) => point(t, `${path}.terminals[${i}]`)),
    parts: arr(o.parts, `${path}.parts`).map((p, i) => part(p, `${path}.parts[${i}]`)),
    choices,
    measureBudget: int(o.measureBudget, `${path}.measureBudget`, 1),
  };
  if (o.wires !== undefined) box.wires = arr(o.wires, `${path}.wires`).map((w, i) => wire(w, `${path}.wires[${i}]`));
  return box;
}

function allowed(v: unknown, path: string): NonNullable<StageDef['allowedValues']> {
  const o = obj(v, path);
  const out: NonNullable<StageDef['allowedValues']> = {};
  for (const [k, list] of Object.entries(o)) {
    const type = k as PartType;
    if (!PART_TYPES.includes(type) || !isValuedType(type)) return fail(`${path}.${k}`, 'は値を制限できない部品です');
    const values = arr(list, `${path}.${k}`).map((n, i) => num(n, `${path}.${k}[${i}]`));
    if (values.length === 0) fail(`${path}.${k}`, 'は空にできません');
    out[type] = values;
  }
  return out;
}

function hints(v: unknown, path: string): string[] {
  const list = arr(v, path).map((t, i) => str(t, `${path}[${i}]`));
  if (list.length < 1 || list.length > 3) fail(path, 'は 1〜3 個でなければなりません');
  return list;
}

function switchEvents(v: unknown, path: string): NonNullable<StageDef['switchEvents']> {
  const o = obj(v, path);
  const out: NonNullable<StageDef['switchEvents']> = {};
  if (o.switch !== undefined) {
    out.switch = arr(o.switch, `${path}.switch`).map((e, i): SwitchEvent => {
      const q = obj(e, `${path}.switch[${i}]`);
      if (typeof q.closed !== 'boolean') fail(`${path}.switch[${i}].closed`, 'は真偽値でなければなりません');
      return { t: num(q.t, `${path}.switch[${i}].t`), closed: q.closed as boolean };
    });
  }
  if (o.spdt !== undefined) {
    out.spdt = arr(o.spdt, `${path}.spdt`).map((e, i): SpdtEvent => {
      const q = obj(e, `${path}.spdt[${i}]`);
      if (q.to !== 'a' && q.to !== 'b') fail(`${path}.spdt[${i}].to`, 'は a か b でなければなりません');
      return { t: num(q.t, `${path}.spdt[${i}].t`), to: q.to as 'a' | 'b' };
    });
  }
  return out;
}

/** JSON から読んだ値を検証して StageDef にする。不正なら理由つきの Error。 */
export function validateStage(raw: unknown): StageDef {
  const o = obj(raw, 'stage');
  const b = obj(o.board, 'board');
  const stage: StageDef = {
    id: int(o.id, 'id', o.custom === true ? 0 : 1), // 自作の問題は 0(使う側でふる。T108)
    title: str(o.title, 'title'),
    goal: str(o.goal, 'goal'),
    durationS: num(o.durationS, 'durationS'),
    judge: judgeSpec(o.judge, 'judge'),
    board: { cols: int(b.cols, 'board.cols', 1), rows: int(b.rows, 'board.rows', 1) },
    markers: arr(o.markers, 'markers').map((m, i) => marker(m, `markers[${i}]`)),
    ground: { y: int(obj(o.ground, 'ground').y, 'ground.y', 0) },
    fixedParts: arr(o.fixedParts, 'fixedParts').map((p, i) => part(p, `fixedParts[${i}]`)),
    probes: arr(o.probes, 'probes').map((p, i) => probe(p, `probes[${i}]`)),
    hints: hints(o.hints, 'hints'),
    circuitName: str(o.circuitName, 'circuitName'),
    reference: board(o.reference, 'reference'),
  };
  if (o.fixedWires !== undefined) {
    stage.fixedWires = arr(o.fixedWires, 'fixedWires').map((w, i): Wire => ({ ...wire(w, `fixedWires[${i}]`), fixed: true }));
  }
  if (o.slots !== undefined) stage.slots = arr(o.slots, 'slots').map((q, i) => slot(q, `slots[${i}]`));
  if (o.limits !== undefined) stage.limits = counts(o.limits, 'limits');
  if (o.dtS !== undefined) stage.dtS = num(o.dtS, 'dtS');
  if (o.allowedValues !== undefined) stage.allowedValues = allowed(o.allowedValues, 'allowedValues');
  if (o.switchEvents !== undefined) stage.switchEvents = switchEvents(o.switchEvents, 'switchEvents');
  if (o.debut !== undefined) stage.debut = itemCounts(o.debut, 'debut');
  if (o.coach !== undefined) {
    if (o.coach !== true) fail('coach', 'は省略か true でなければなりません');
    stage.coach = true;
  }
  if (o.practice !== undefined) {
    if (o.practice !== true) fail('practice', 'は省略か true でなければなりません');
    stage.practice = true;
  }
  if (o.lab !== undefined) {
    if (o.lab !== true) fail('lab', 'は省略か true でなければなりません');
    stage.lab = true;
  }
  if (o.thermalNoise !== undefined) {
    if (o.thermalNoise !== true) fail('thermalNoise', 'は省略か true でなければなりません');
    if (!stage.lab) fail('thermalNoise', 'は実験室の面にだけ付けられます');
    stage.thermalNoise = true;
  }
  if (o.custom !== undefined) {
    if (o.custom !== true) fail('custom', 'は省略か true でなければなりません');
    if (stage.lab) fail('custom', 'は実験室の面には付けられません');
    stage.custom = true;
  }
  if (o.fault !== undefined) stage.fault = fault(o.fault, 'fault');
  if (o.blackBox !== undefined) stage.blackBox = blackBox(o.blackBox, 'blackBox');
  checkConsistency(stage);
  return stage;
}

function checkConsistency(stage: StageDef): void {
  const { cols, rows } = stage.board;
  const inside = (x: number, y: number): boolean => x >= 0 && x < cols && y >= 0 && y < rows;
  const where = `ステージ ${stage.id}`;

  // 面の番号は並びで変わるので、文に「面 N」と書かない(T73。題名で言い換える)
  for (const [path, text] of [['goal', stage.goal], ...stage.hints.map((t, i): [string, string] => [`hints[${i}]`, t])]) {
    if (/面 ?[0-9]/.test(text)) fail(path, 'に「面 N」と書けません(題名で言い換える)');
  }
  if (stage.durationS <= 0) fail('durationS', 'は正でなければなりません');
  if (stage.lab || stage.custom) {
    // 実験室(T91)・自作の問題(T108): 観測時間に合わせて刻みが変わるので、候補ではなく範囲で確かめる
    if (stage.dtS !== undefined && !(stage.dtS >= 1e-6 && Math.round(stage.durationS / stage.dtS) <= 20000)) {
      fail('dtS', 'は 1e-6 以上で、ステップ数(durationS / dtS)が 20000 以下でなければなりません');
    }
  } else if (stage.dtS !== undefined && !ALLOWED_DT_S.includes(stage.dtS)) {
    fail('dtS', 'は 1e-3・5e-4・2e-4・1e-4 のどれかでなければなりません');
  }
  const fromS = stage.judge.fromS;
  if (fromS !== undefined && !(fromS >= 0 && fromS < stage.durationS)) fail('judge.fromS', 'は 0 以上 durationS 未満でなければなりません');
  if (stage.probes.length === 0) fail('probes', 'は 1 つ以上必要です');
  if (stage.judge.type === 'logic') checkLogicShape(stage, stage.judge, fail);
  if (stage.judge.type === 'ripple' && stage.probes.length !== 1) fail('probes', 'は ripple の面では 1 つだけです');

  if (stage.ground.y >= rows) fail('ground.y', 'が盤面の外です');
  if (stage.markers.some((m) => m.label === 'GND')) fail('markers', 'に GND を書いてはいけません(ground のレールが GND です)');
  const labels = new Set<string>();
  for (const m of stage.markers) {
    if (labels.has(m.label)) fail('markers', `のラベル ${m.label} が重複しています`);
    labels.add(m.label);
    if (!inside(m.x, m.y)) fail('markers', `の ${m.label} が盤面の外です`);
    if (m.y === stage.ground.y) fail('markers', `の ${m.label} が GND レールの上にあります`);
  }

  const fixedIds = new Set<string>();
  for (const p of stage.fixedParts) {
    if (!p.fixed) fail('fixedParts', `の ${p.id} に fixed: true がありません`);
    if (fixedIds.has(p.id)) fail('fixedParts', `の id ${p.id} が重複しています`);
    fixedIds.add(p.id);
    if (terminalPositions(p).some((t) => !inside(t.x, t.y))) fail('fixedParts', `の ${p.id} が盤面の外にはみ出しています`);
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
    fail('reference', 'は、スイッチの時刻が決まっている面(switchEvents がある面)では timing を持てません');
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
