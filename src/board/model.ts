import type { SourceParams } from '../sim/types';
import { CATALOG } from './catalog';

export type PartType =
  | 'battery'
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'pot'
  | 'varcap'
  | 'switch'
  | 'spdt'
  | 'diode'
  | 'led'
  | 'zener'
  | 'npn'
  | 'opamp'
  | 'acSource'
  | 'ammeter';
export type Rot = 0 | 90 | 180 | 270;
export interface GridPoint {
  x: number;
  y: number;
}

/** スイッチ・切替スイッチの動かし方(T70)。start: スイッチは 0 = 開・1 = 閉、切替スイッチは 0 = a(上側)・1 = b(下側)。flips: 切り替える時刻 [s]。 */
export interface SwitchTiming {
  start: 0 | 1;
  flips: number[];
}

/** 切り替える時刻の刻み [s]。 */
export const TIMING_STEP_S = 0.1;
/** 切り替えの最大回数。 */
export const MAX_FLIPS = 4;

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
  value?: number; // battery / resistor / capacitor / inductor / pot(全体の抵抗)/ varcap(最大の容量)/ zener(降伏電圧)
  /** 調整(0〜1、0.001 刻み)。adjustable の部品(pot / varcap)だけが持つ。置いたときは 0.5(T45)。 */
  setting?: number;
  params?: SourceParams; // acSource
  /** switch・spdt だけが持つ。時刻を決められる面で、最初の状態と切り替える時刻(T70)。 */
  timing?: SwitchTiming;
  fixed?: boolean; // ステージが置いた固定部品
}
export interface Wire {
  id: string;
  from: GridPoint;
  to: GridPoint;
}
export interface BoardState {
  parts: PlacedPart[];
  wires: Wire[];
}

export interface Marker {
  label: string; // 'GND', 'OUT', 'OUT1', 'OUT2' など
  x: number;
  y: number;
  rail?: boolean; // GND レールの点(stageMarkers が展開したもの)
}

export type StageProbe =
  | { kind: 'voltage'; marker: string; label: string } // V(marker) − V(GND)
  | { kind: 'current'; fixedPartId: string; label: string }; // 固定の電流計

export type ValuedType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'zener';

export interface BoardConstraints {
  cols: number;
  rows: number;
  limits: Partial<Record<PartType, number>>;
  allowedValues?: Partial<Record<ValuedType, number[]>>;
  /** 観測時間 [s]。あれば timing の flips がこれより小さいことも調べる。 */
  durationS?: number;
}

export const EMPTY_BOARD: BoardState = { parts: [], wires: [] };

// ---- 端子位置 ----

function rotateOffset(dx: number, dy: number, rot: Rot): [number, number] {
  let x = dx;
  let y = dy;
  for (let i = 0; i < rot / 90; i++) [x, y] = [-y, x];
  return [x || 0, y || 0]; // -0 を 0 にそろえる
}

export function terminalPositions(
  part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>,
): { name: string; x: number; y: number }[] {
  return CATALOG[part.type].terminals.map((t) => {
    const [dx, dy] = rotateOffset(t.dx, t.dy, part.rot);
    return { name: t.name, x: part.x + dx, y: part.y + dy };
  });
}

/** 部品の本体が占める格子点(端子は含まない)。 */
export function bodyPositions(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>): GridPoint[] {
  return CATALOG[part.type].body.map((b) => {
    const [dx, dy] = rotateOffset(b.dx, b.dy, part.rot);
    return { x: part.x + dx, y: part.y + dy };
  });
}

// ---- id ----

function nextId(ids: string[], prefix: string): string {
  let max = 0;
  for (const id of ids) {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(id);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${max + 1}`;
}

export const nextPartId = (board: BoardState): string =>
  nextId(
    board.parts.map((p) => p.id),
    'p',
  );
export const nextWireId = (board: BoardState): string =>
  nextId(
    board.wires.map((w) => w.id),
    'w',
  );

// ---- 編集操作(不変更新) ----

const samePoint = (a: GridPoint, b: GridPoint): boolean => a.x === b.x && a.y === b.y;

function findPart(board: BoardState, id: string): PlacedPart | undefined {
  return board.parts.find((p) => p.id === id);
}

function replacePart(board: BoardState, part: PlacedPart): BoardState {
  return { ...board, parts: board.parts.map((p) => (p.id === part.id ? part : p)) };
}

/** 部品の端子が移った分だけ、旧端子位置にあった配線の端点を動かす。 */
function followTerminals(
  wires: Wire[],
  before: { x: number; y: number }[],
  after: { x: number; y: number }[],
): Wire[] {
  const remap = (p: GridPoint): GridPoint => {
    const i = before.findIndex((q) => samePoint(q, p));
    return i < 0 ? p : { x: after[i].x, y: after[i].y };
  };
  return wires.map((w) => ({ ...w, from: remap(w.from), to: remap(w.to) }));
}

/**
 * 長さ 0 の配線と、同じ 2 点を結ぶ配線(逆向きも)の 2 本目以降を消す。
 * 何も消さなければ同じ参照を返す。
 */
export function normalizeWires(board: BoardState): BoardState {
  const seen = new Set<string>();
  const wires = board.wires.filter((w) => {
    if (samePoint(w.from, w.to)) return false;
    const a = `${w.from.x},${w.from.y}`;
    const b = `${w.to.x},${w.to.y}`;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return wires.length === board.wires.length ? board : { ...board, wires };
}

export interface NewPart {
  type: PartType;
  x: number;
  y: number;
  rot?: Rot;
  value?: number;
  /** adjustable の部品の調整。省くと DEFAULT_SETTING。 */
  setting?: number;
  params?: SourceParams;
  timing?: SwitchTiming;
  fixed?: boolean;
}

/** 調整の既定値(置いたとき)。 */
export const DEFAULT_SETTING = 0.5;

/** 調整を 0〜1 に収め、0.001 刻みに丸める。 */
export function roundSetting(setting: number): number {
  const s = Math.min(1, Math.max(0, setting));
  return Math.round(s * 1000) / 1000;
}

/** 部品を足す。新しい部品は parts の末尾に入る。value を省くとカタログの既定値になる。adjustable の部品は setting を持つ。 */
export function addPart(board: BoardState, spec: NewPart): BoardState {
  const part: PlacedPart = { id: nextPartId(board), type: spec.type, x: spec.x, y: spec.y, rot: spec.rot ?? 0 };
  const value = spec.value ?? CATALOG[spec.type].defaultValue;
  if (value !== undefined) part.value = value;
  if (CATALOG[spec.type].adjustable) part.setting = roundSetting(spec.setting ?? DEFAULT_SETTING);
  if (spec.params) part.params = spec.params;
  if (spec.timing && hasTiming(spec.type)) part.timing = spec.timing;
  if (spec.fixed) part.fixed = true;
  return { ...board, parts: [...board.parts, part] };
}

/** 基準点を (x, y) へ動かす。端子についていた配線の端点も一緒に動く。 */
export function movePart(board: BoardState, id: string, x: number, y: number): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed) return board;
  if (part.x === x && part.y === y) return board;
  const moved = { ...part, x, y };
  return normalizeWires({
    parts: board.parts.map((p) => (p.id === id ? moved : p)),
    wires: followTerminals(board.wires, terminalPositions(part), terminalPositions(moved)),
  });
}

/**
 * 部品の中心(rot 0 のオフセット (1,0) の点)を動かさずに、時計回りへ 90° 回す。
 * shift を渡すと、回したあとの基準点をさらにその分だけずらす(盤の端や重なりを避けるとき)。
 * 端子についていた配線の端点も一緒に動く。
 */
export function rotatePart(board: BoardState, id: string, shift: { dx: number; dy: number } = { dx: 0, dy: 0 }): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed) return board;
  const [cx, cy] = rotateOffset(1, 0, part.rot);
  const rot = ((part.rot + 90) % 360) as Rot;
  const [nx, ny] = rotateOffset(1, 0, rot);
  const rotated: PlacedPart = { ...part, rot, x: part.x + cx - nx + shift.dx, y: part.y + cy - ny + shift.dy };
  return normalizeWires({
    parts: board.parts.map((p) => (p.id === id ? rotated : p)),
    wires: followTerminals(board.wires, terminalPositions(part), terminalPositions(rotated)),
  });
}

/** 部品を消す。端子だけにつながっていた配線は残す。 */
export function removePart(board: BoardState, id: string): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed) return board;
  return { ...board, parts: board.parts.filter((p) => p.id !== id) };
}

export function setPartValue(board: BoardState, id: string, value: number): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed || CATALOG[part.type].valueKind === null || part.value === value) return board;
  return replacePart(board, { ...part, value });
}

/** adjustable の部品の調整を変える(0〜1、0.001 刻みに丸める)。それ以外の部品・固定部品・同じ値なら元の盤面。 */
export function setPartSetting(board: BoardState, id: string, setting: number): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed || !CATALOG[part.type].adjustable) return board;
  const next = roundSetting(setting);
  if (part.setting === next) return board;
  return replacePart(board, { ...part, setting: next });
}

const hasTiming = (type: PartType): boolean => type === 'switch' || type === 'spdt';

/** 置いたスイッチ類の既定の timing: 最初は開(a)で、観測時間の 1/3(0.1 秒に丸める。最小 0.1)で切り替える。 */
export function defaultTiming(durationS: number): SwitchTiming {
  const d = Math.max(TIMING_STEP_S, Math.round(durationS / 3 / TIMING_STEP_S) * TIMING_STEP_S);
  return { start: 0, flips: [Number(d.toFixed(1))] };
}

const sameTiming = (a: SwitchTiming | undefined, b: SwitchTiming): boolean =>
  a !== undefined && a.start === b.start && a.flips.length === b.flips.length && a.flips.every((t, i) => t === b.flips[i]);

/** timing の形の問題(日本語)。正しければ null。durationS があれば flips < durationS も調べる。 */
export function timingProblem(v: unknown, durationS?: number): string | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return 'timing はオブジェクトでなければなりません';
  const t = v as { start?: unknown; flips?: unknown };
  if (t.start !== 0 && t.start !== 1) return 'timing.start は 0 か 1 でなければなりません';
  if (!Array.isArray(t.flips)) return 'timing.flips は配列でなければなりません';
  if (t.flips.length > MAX_FLIPS) return `切り替えは ${MAX_FLIPS} 回までです`;
  let prev = 0;
  for (const f of t.flips as unknown[]) {
    if (typeof f !== 'number' || !Number.isFinite(f) || !(f > 0)) return '切り替えの時刻は 0 より大きい数でなければなりません';
    if (Math.abs(f / TIMING_STEP_S - Math.round(f / TIMING_STEP_S)) > 1e-9) return `切り替えの時刻は ${TIMING_STEP_S} 秒の倍数でなければなりません`;
    if (!(f > prev)) return '切り替えの時刻は小さい順に並べてください';
    if (durationS !== undefined && !(f < durationS)) return '切り替えの時刻が観測時間の外です';
    prev = f;
  }
  return null;
}

/** スイッチ・切替スイッチの timing を変える。それ以外の部品・固定部品・同じ値なら元の盤面。 */
export function setPartTiming(board: BoardState, id: string, timing: SwitchTiming): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed || !hasTiming(part.type) || sameTiming(part.timing, timing)) return board;
  return replacePart(board, { ...part, timing: { start: timing.start, flips: [...timing.flips] } });
}

export function addWire(board: BoardState, from: GridPoint, to: GridPoint): BoardState {
  const wire: Wire = { id: nextWireId(board), from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } };
  return { ...board, wires: [...board.wires, wire] };
}

export function removeWire(board: BoardState, id: string): BoardState {
  if (!board.wires.some((w) => w.id === id)) return board;
  return { ...board, wires: board.wires.filter((w) => w.id !== id) };
}

/** 固定部品だけ残して全消去する。 */
export function clearBoard(board: BoardState): BoardState {
  return { parts: board.parts.filter((p) => p.fixed), wires: [] };
}

/** 盤面に固定部品を足す(同じ id がすでにあれば重ねない)。固定部品は先頭に入る。 */
export function withFixedParts(fixedParts: PlacedPart[], board: BoardState): BoardState {
  const have = new Set(board.parts.map((p) => p.id));
  const missing = fixedParts.filter((p) => !have.has(p.id)).map((p) => ({ ...p, fixed: true }));
  if (missing.length === 0) return board;
  return { ...board, parts: [...missing, ...board.parts] };
}

// ---- 検証 ----

const VALUED_TYPES: readonly PartType[] = ['battery', 'resistor', 'capacitor', 'inductor', 'pot', 'varcap', 'zener'];

/** 値を持ち、allowedValues で絞れる種類か。 */
export function isValuedType(type: PartType): type is ValuedType {
  return VALUED_TYPES.includes(type);
}

const nearlyEqual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** 問題の日本語メッセージを返す。正しい盤面なら空配列。 */
export function validateBoard(board: BoardState, constraints: BoardConstraints): string[] {
  const { cols, rows, limits, allowedValues, durationS } = constraints;
  const issues: string[] = [];
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;

  for (const part of board.parts) {
    const out = terminalPositions(part).some((t) => !inside(t));
    if (out) issues.push(`${CATALOG[part.type].label}(${part.id})が盤面の外にはみ出しています`);
  }
  for (const w of board.wires) {
    if (!inside(w.from) || !inside(w.to)) issues.push(`配線(${w.id})が盤面の外にはみ出しています`);
  }

  const counts = new Map<PartType, number>();
  for (const part of board.parts) {
    if (!part.fixed) counts.set(part.type, (counts.get(part.type) ?? 0) + 1);
  }
  for (const [type, n] of counts) {
    const limit = limits[type] ?? 0;
    if (n > limit) issues.push(`${CATALOG[type].label}は ${limit} 個までです(いま ${n} 個)`);
  }

  for (const part of board.parts) {
    const adjustable = CATALOG[part.type].adjustable;
    const s = part.setting;
    if (adjustable && (s === undefined || !(s >= 0 && s <= 1))) {
      issues.push(`${CATALOG[part.type].label}(${part.id})の調整は 0〜1 でなければなりません`);
    } else if (!adjustable && s !== undefined) {
      issues.push(`${CATALOG[part.type].label}(${part.id})は調整できない部品です`);
    }
  }

  for (const part of board.parts) {
    if (part.fixed) continue;
    if (!isValuedType(part.type)) continue;
    const allowed = allowedValues?.[part.type] ?? CATALOG[part.type].candidates ?? [];
    const v = part.value;
    if (v === undefined || !allowed.some((a) => nearlyEqual(a, v))) {
      issues.push(`${CATALOG[part.type].label}(${part.id})に使えない値です`);
    }
  }

  for (const part of board.parts) {
    if (part.timing === undefined) continue;
    if (!hasTiming(part.type)) {
      issues.push(`${CATALOG[part.type].label}(${part.id})はタイミングを持てない部品です`);
      continue;
    }
    const problem = timingProblem(part.timing, durationS);
    if (problem) issues.push(`${CATALOG[part.type].label}(${part.id})の${problem}`);
  }

  const seen = new Set<string>();
  for (const w of board.wires) {
    if (samePoint(w.from, w.to)) {
      issues.push(`配線(${w.id})の長さが 0 です`);
      continue;
    }
    const a = `${w.from.x},${w.from.y}`;
    const b = `${w.to.x},${w.to.y}`;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seen.has(key)) issues.push(`配線(${w.id})が同じ 2 点を結ぶ別の配線と重なっています`);
    seen.add(key);
  }
  return issues;
}
