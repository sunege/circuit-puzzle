import type { SourceParams } from '../sim/types';
import { CATALOG } from './catalog';

export type PartType =
  | 'battery'
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'switch'
  | 'spdt'
  | 'diode'
  | 'acSource'
  | 'ammeter';
export type Rot = 0 | 90 | 180 | 270;
export interface GridPoint {
  x: number;
  y: number;
}

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
  value?: number; // battery / resistor / capacitor / inductor
  params?: SourceParams; // acSource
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

export type ValuedType = 'battery' | 'resistor' | 'capacitor' | 'inductor';

export interface BoardConstraints {
  cols: number;
  rows: number;
  limits: Partial<Record<PartType, number>>;
  allowedValues?: Partial<Record<ValuedType, number[]>>;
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

export interface NewPart {
  type: PartType;
  x: number;
  y: number;
  rot?: Rot;
  value?: number;
  params?: SourceParams;
  fixed?: boolean;
}

/** 部品を足す。新しい部品は parts の末尾に入る。value を省くとカタログの既定値になる。 */
export function addPart(board: BoardState, spec: NewPart): BoardState {
  const part: PlacedPart = { id: nextPartId(board), type: spec.type, x: spec.x, y: spec.y, rot: spec.rot ?? 0 };
  const value = spec.value ?? CATALOG[spec.type].defaultValue;
  if (value !== undefined) part.value = value;
  if (spec.params) part.params = spec.params;
  if (spec.fixed) part.fixed = true;
  return { ...board, parts: [...board.parts, part] };
}

/** 基準点を (x, y) へ動かす。端子についていた配線の端点も一緒に動く。 */
export function movePart(board: BoardState, id: string, x: number, y: number): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed) return board;
  if (part.x === x && part.y === y) return board;
  const moved = { ...part, x, y };
  return {
    parts: board.parts.map((p) => (p.id === id ? moved : p)),
    wires: followTerminals(board.wires, terminalPositions(part), terminalPositions(moved)),
  };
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
  return {
    parts: board.parts.map((p) => (p.id === id ? rotated : p)),
    wires: followTerminals(board.wires, terminalPositions(part), terminalPositions(rotated)),
  };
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

const nearlyEqual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** 問題の日本語メッセージを返す。正しい盤面なら空配列。 */
export function validateBoard(board: BoardState, constraints: BoardConstraints): string[] {
  const { cols, rows, limits, allowedValues } = constraints;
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
    if (part.fixed) continue;
    if (part.type !== 'battery' && part.type !== 'resistor' && part.type !== 'capacitor') continue;
    const allowed = allowedValues?.[part.type] ?? CATALOG[part.type].candidates ?? [];
    const v = part.value;
    if (v === undefined || !allowed.some((a) => nearlyEqual(a, v))) {
      issues.push(`${CATALOG[part.type].label}(${part.id})に使えない値です`);
    }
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
