import { CATALOG, PART_FAMILIES, PART_TYPES, familyOf } from '../board/catalog';
import type { PartFamily } from '../board/catalog';
import { hasItemValue, itemKey, parseItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { isValuedType, timingProblem } from '../board/model';
import type { BoardState, GridPoint, Marker, PartType, PlacedPart, Rot, StageProbe, SwitchTiming, Wire } from '../board/model';
import type { JudgeSpec } from '../judge/judge';
import { readPenParams } from '../board/pen';
import { readTracerParams } from '../board/tracer';
import { readSourceParams } from '../sim/source';
import type { SpdtEvent, SwitchEvent } from '../sim/types';
import type { BlackBoxChoice, BlackBoxDef, FaultDef, SlotDef, StageDef } from './types';

/** 面の JSON を読む小さな部品(型の検査と、部品・配線・判定などの読み取り)。validate.ts が使う。 */
export type Obj = Record<string, unknown>;

export function fail(path: string, msg: string): never {
  throw new Error(`ステージ定義が不正です: ${path} ${msg}`);
}

export function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'はオブジェクトでなければなりません');
  return v as Obj;
}

export function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'は配列でなければなりません');
  return v as unknown[];
}

export function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v === '') fail(path, 'は空でない文字列でなければなりません');
  return v as string;
}

export function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'は有限の数でなければなりません');
  return v as number;
}

export function int(v: unknown, path: string, min: number): number {
  const n = num(v, path);
  if (!Number.isInteger(n) || n < min) fail(path, `は ${min} 以上の整数でなければなりません`);
  return n;
}

export function partType(v: unknown, path: string): PartType {
  if (typeof v !== 'string' || !PART_TYPES.includes(v as PartType)) fail(path, 'は部品の種類でなければなりません');
  return v as PartType;
}

export function point(v: unknown, path: string): GridPoint {
  const o = obj(v, path);
  return { x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0) };
}

export function part(v: unknown, path: string): PlacedPart {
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
  if (o.label !== undefined) p.label = str(o.label, `${path}.label`); // 部品の文字の置き換え(「学ぶ」の面の固定部品)
  if (o.tracer !== undefined && p.type === 'tracer') p.tracer = readTracerParams(o.tracer); // T292。壊れた欄は既定に直す
  if (o.pen !== undefined && p.type === 'pen') p.pen = readPenParams(o.pen); // T297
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

export function wire(v: unknown, path: string): Wire {
  const o = obj(v, path);
  return { id: str(o.id, `${path}.id`), from: point(o.from, `${path}.from`), to: point(o.to, `${path}.to`) };
}

export function slot(v: unknown, path: string): SlotDef {
  const o = obj(v, path);
  const rot = num(o.rot, `${path}.rot`);
  if (![0, 90, 180, 270].includes(rot)) fail(`${path}.rot`, 'は 0/90/180/270 のどれかでなければなりません');
  return { type: partType(o.type, `${path}.type`), x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0), rot: rot as Rot };
}

export function bits(v: unknown, path: string): (0 | 1)[] {
  return arr(v, path).map((x, i) => {
    if (x !== 0 && x !== 1) return fail(`${path}[${i}]`, 'は 0 か 1 でなければなりません');
    return x;
  });
}

export function logicSpec(o: Record<string, unknown>, path: string): JudgeSpec {
  const inputs = arr(o.inputs, `${path}.inputs`).map((x, i) => str(x, `${path}.inputs[${i}]`));
  const rows = arr(o.rows, `${path}.rows`).map((r, i) => {
    const ro = obj(r, `${path}.rows[${i}]`);
    return { atS: num(ro.atS, `${path}.rows[${i}].atS`), in: bits(ro.in, `${path}.rows[${i}].in`), out: bits(ro.out, `${path}.rows[${i}].out`) };
  });
  return { type: 'logic', inputs, rows };
}

/** 精度の星の上限(正の数。T225)。 */
function precisionNum(v: unknown, path: string): number {
  const n = num(v, path);
  if (n <= 0) fail(path, 'は正の数でなければなりません');
  return n;
}

export function judgeSpec(v: unknown, path: string): JudgeSpec {
  const o = obj(v, path);
  if (o.type === 'waveform') {
    const spec: JudgeSpec = { type: 'waveform', tolerance: num(o.tolerance, `${path}.tolerance`) };
    if (o.fromS !== undefined) spec.fromS = num(o.fromS, `${path}.fromS`);
    if (o.precision !== undefined) spec.precision = precisionNum(o.precision, `${path}.precision`); // T225
    return spec;
  }
  if (o.type === 'envelope') {
    const spec: JudgeSpec = { type: 'envelope', tolerance: num(o.tolerance, `${path}.tolerance`) }; // T219
    if (o.fromS !== undefined) spec.fromS = num(o.fromS, `${path}.fromS`);
    if (o.precision !== undefined) spec.precision = precisionNum(o.precision, `${path}.precision`); // T225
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
  return fail(`${path}.type`, 'は waveform・envelope・ripple・oscillation・answer・logic のどれかでなければなりません');
}

export function marker(v: unknown, path: string): Marker {
  const o = obj(v, path);
  return { label: str(o.label, `${path}.label`), x: int(o.x, `${path}.x`, 0), y: int(o.y, `${path}.y`, 0) };
}

export function probe(v: unknown, path: string): StageProbe {
  const o = obj(v, path);
  if (o.kind === 'voltage') return { kind: 'voltage', marker: str(o.marker, `${path}.marker`), label: str(o.label, `${path}.label`) };
  if (o.kind === 'current') {
    return { kind: 'current', fixedPartId: str(o.fixedPartId, `${path}.fixedPartId`), label: str(o.label, `${path}.label`) };
  }
  return fail(`${path}.kind`, 'は voltage か current でなければなりません');
}

export function counts(v: unknown, path: string): Partial<Record<PartType, number>> {
  const o = obj(v, path);
  const out: Partial<Record<PartType, number>> = {};
  for (const [k, n] of Object.entries(o)) out[partType(k, `${path}.${k}`)] = int(n, `${path}.${k}`, 0);
  return out;
}

export function itemCounts(v: unknown, path: string): Record<ItemKey, number> {
  const o = obj(v, path);
  const out: Record<ItemKey, number> = {};
  for (const [k, n] of Object.entries(o)) {
    if (!parseItemKey(k)) fail(`${path}.${k}`, 'は品物のキー(resistor:1000、switch など)でなければなりません');
    out[k] = int(n, `${path}.${k}`, 0);
  }
  return out;
}

/**
 * 部品セット(T258・T264・T267): 種類 → { count(1 以上の整数), values(値のある種類だけ。空でない・重複なし。小さい順に直す) }。
 * まとまり(transistor・gate)→ { count, types(使える仲間。空でない・重複なし。`PART_FAMILIES` の順に直す) }。仲間の種類を直接のキーにはできない。1 つ以上。
 */
export function kitEntries(v: unknown, path: string): NonNullable<StageDef['kit']> {
  const o = obj(v, path);
  const out: NonNullable<StageDef['kit']> = {};
  const families = Object.keys(PART_FAMILIES) as PartFamily[];
  for (const [k, e] of Object.entries(o)) {
    const eo = obj(e, `${path}.${k}`);
    const count = int(eo.count, `${path}.${k}.count`, 1);
    const family = families.find((f) => f === k);
    if (family) {
      if (eo.values !== undefined) fail(`${path}.${k}.values`, 'はまとまりには書けません');
      const types = arr(eo.types, `${path}.${k}.types`).map((t, i) => str(t, `${path}.${k}.types[${i}]`));
      if (types.length === 0) fail(`${path}.${k}.types`, 'は空にできません');
      if (new Set(types).size !== types.length) fail(`${path}.${k}.types`, 'に重複があります');
      for (const t of types) if (!(PART_FAMILIES[family] as readonly string[]).includes(t)) fail(`${path}.${k}.types`, `の ${t} は ${k} の仲間ではありません`);
      out[family] = { count, types: PART_FAMILIES[family].filter((t) => types.includes(t)) };
      continue;
    }
    const type = k as PartType;
    if (!PART_TYPES.includes(type) || !CATALOG[type].placeable) fail(`${path}.${k}`, 'は置ける部品の種類でなければなりません');
    const fam = familyOf(type);
    if (fam !== null) fail(`${path}.${k}`, `は ${fam} の types に書きます`);
    if (eo.types !== undefined) fail(`${path}.${k}.types`, 'はまとまり(transistor・gate)にだけ書けます');
    if (!hasItemValue(type)) {
      if (eo.values !== undefined) fail(`${path}.${k}.values`, 'は値のない種類には書けません');
      out[type] = { count };
      continue;
    }
    const values = arr(eo.values, `${path}.${k}.values`).map((n, i) => num(n, `${path}.${k}.values[${i}]`));
    if (values.length === 0) fail(`${path}.${k}.values`, 'は空にできません');
    if (new Set(values).size !== values.length) fail(`${path}.${k}.values`, 'に重複があります');
    for (const x of values) if (parseItemKey(itemKey(type, x)) === null) fail(`${path}.${k}.values`, `の ${x} は使える値ではありません`);
    out[type] = { count, values: [...values].sort((a, b) => a - b) };
  }
  if (Object.keys(out).length === 0) fail(path, 'は 1 つ以上の種類が必要です');
  return out;
}

export function board(v: unknown, path: string): BoardState {
  const o = obj(v, path);
  const out: BoardState = {
    parts: arr(o.parts, `${path}.parts`).map((p, i) => part(p, `${path}.parts[${i}]`)),
    wires: arr(o.wires, `${path}.wires`).map((w, i) => wire(w, `${path}.wires[${i}]`)),
  };
  // 新品に交換した固定部品(故障の面の想定解。T104)
  if (o.repaired !== undefined) out.repaired = arr(o.repaired, `${path}.repaired`).map((x, i) => str(x, `${path}.repaired[${i}]`));
  return out;
}

export function fault(v: unknown, path: string): FaultDef {
  const o = obj(v, path);
  if (o.mode !== 'open' && o.mode !== 'short' && o.mode !== 'value') fail(`${path}.mode`, 'は open・short・value のどれかでなければなりません');
  const f: FaultDef = { partId: str(o.partId, `${path}.partId`), mode: o.mode as FaultDef['mode'], maxRepairs: int(o.maxRepairs, `${path}.maxRepairs`, 1) };
  if (o.value !== undefined) f.value = num(o.value, `${path}.value`);
  return f;
}

export function blackBox(v: unknown, path: string): BlackBoxDef {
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

export function allowed(v: unknown, path: string): NonNullable<StageDef['allowedValues']> {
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

export function hints(v: unknown, path: string): string[] {
  const list = arr(v, path).map((t, i) => str(t, `${path}[${i}]`));
  if (list.length < 1 || list.length > 3) fail(path, 'は 1〜3 個でなければなりません');
  return list;
}

export function switchEvents(v: unknown, path: string): NonNullable<StageDef['switchEvents']> {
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

