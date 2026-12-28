import type { SourceParams } from '../sim/types';
import type { PenParams } from './pen';
import type { TracerParams } from './tracer';
import { CATALOG, familyOf } from './catalog';
import type { PartFamily } from './catalog';
import { limitIssues } from './limits';
import { normalizeWires } from './fixed';
import { boxAreaIssues } from './blackBox';
import type { BoxArea } from './blackBox';
import { markerMovesIssues, markerOffIssues } from './markers';
import type { MarkerRules } from './markers';
import { rotateOffset, terminalPositions } from './shape';

export { clearBoard, normalizeWires, withFixedParts } from './fixed';
export { bodyPositions, terminalPositions } from './shape';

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
  | 'pnp'
  | 'nmos'
  | 'pmos'
  | 'opamp'
  | 'gateAnd'
  | 'gateOr'
  | 'gateNot'
  | 'gateNand'
  | 'gateNor'
  | 'gateXor'
  | 'srLatch' | 'dLatch' | 'dFlipFlop'
  | 'transformer'
  | 'multiplier'
  | 'delay'
  | 'keyboard'
  | 'tracer'
  | 'pen'
  | 'acSource'
  | 'ammeter'
  | 'speaker';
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
/** 保存・読み込みで受ける timing の時刻の刻み [s]。面のスイッチの時刻(0.05 s・0.15 s)を回路例に写すため、UI の刻みより細かい */
export const TIMING_VALID_STEP_S = 0.05;
/** 切り替えの最大回数。 */
export const MAX_FLIPS = 4;

export interface PlacedPart {
  id: string;
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
  value?: number; // battery / resistor / capacitor / inductor / pot(全体の抵抗)/ varcap(最大の容量)/ zener(降伏電圧)/ transformer(巻数比)/ delay(遅れの長さ [s])
  /** 調整(0〜1、0.001 刻み)。adjustable の部品(pot / varcap)だけが持つ。置いたときは 0.5(T45)。 */
  setting?: number;
  params?: SourceParams; // acSource・keyboard(鍵盤は wave・hz だけ使う。amplitude は 5 固定)
  tracer?: TracerParams; pen?: PenParams; // tracer(T292。測るもの・直列の抵抗)・pen(T297。絵・周の数)だけが持つ設定
  /** switch・spdt だけが持つ。時刻を決められる面で、最初の状態と切り替える時刻(T70)。 */
  timing?: SwitchTiming;
  fixed?: boolean; // ステージが置いた固定部品
  /** 部品の文字(値の札)を、この文字に置き換える。「学ぶ」の面の固定部品が、長くなる信号源の札を短くするために使う。 */
  label?: string;
}
export interface Wire {
  id: string;
  from: GridPoint;
  to: GridPoint;
  /** ステージが置いた固定の配線(T74)。選べず、消せず、全消去でも残る。 */
  fixed?: true;
}
export interface BoardState {
  parts: PlacedPart[];
  wires: Wire[];
  /** 面の定義から動かした OUT の位置(キーはマーカーのラベル。T87)。動かしていなければ省く */
  markerMoves?: Record<string, GridPoint>;
  /** 実験室で消した測定点のラベル(T90)。ふつうの面では持たない。実験室では空でも持つ(あれば T90 以降の形) */
  markerOff?: string[];
  /** 故障の面で新品に交換した固定部品の id(T104)。交換していなければ省く */
  repaired?: string[];
  /** 故障の面で「新品に交換」を押した回数(T245)。元に戻しても減らない。0 なら省く。ないときは `repaired` の数 */
  repairsUsed?: number;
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

export type ValuedType = 'battery' | 'resistor' | 'capacitor' | 'inductor' | 'pot' | 'varcap' | 'zener' | 'transformer' | 'delay';

export interface BoardConstraints {
  cols: number;
  rows: number;
  limits: Partial<Record<PartType, number>>;
  /** まとまり(トランジスタ・論理ゲート。T267)ごとの上限。あれば、固定でない仲間の合計がこれを超えたら問題 */
  familyLimits?: Partial<Record<PartFamily, number>>;
  allowedValues?: Partial<Record<ValuedType, number[]>>;
  /** 観測時間 [s]。あれば timing の flips がこれより小さいことも調べる。 */
  durationS?: number;
  /** OUT を動かせる面の情報(T87)。markerMoves の検証に使う。なければ動かした OUT はすべて問題 */
  markers?: MarkerRules;
  /** ブラックボックスの面の箱(T106)。箱の中(端子の点を除く)に置いた物を問題にする */
  blackBox?: BoxArea;
}

export const EMPTY_BOARD: BoardState = { parts: [], wires: [] };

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

export interface NewPart {
  type: PartType;
  x: number;
  y: number;
  rot?: Rot;
  value?: number;
  /** adjustable の部品の調整。省くと DEFAULT_SETTING。 */
  setting?: number;
  params?: SourceParams;
  tracer?: TracerParams; pen?: PenParams;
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
  if (spec.tracer && spec.type === 'tracer') part.tracer = { ...spec.tracer };
  if (spec.pen && spec.type === 'pen') part.pen = { ...spec.pen, points: spec.pen.points.map(([x, y]): [number, number] => [x, y]) };
  if (spec.timing && hasTiming(spec.type)) part.timing = spec.timing;
  if (spec.fixed) part.fixed = true;
  return { ...board, parts: [...board.parts, part] };
}

/** 移動・回転の選択。allowFixed が true なら固定部品も動かす(T87。固定の配線は動かさない)。 */
export interface MoveOptions {
  allowFixed?: boolean;
}

/** 基準点を (x, y) へ動かす。配線は動かさない(T203。元の場所に残る)。 */
export function movePart(board: BoardState, id: string, x: number, y: number, opts: MoveOptions = {}): BoardState {
  const part = findPart(board, id);
  if (!part || (part.fixed && !opts.allowFixed)) return board;
  if (part.x === x && part.y === y) return board;
  const moved = { ...part, x, y };
  return normalizeWires({ ...board, parts: board.parts.map((p) => (p.id === id ? moved : p)) });
}

/**
 * 部品の中心(rot 0 のオフセット (1,0) の点)を動かさずに、時計回りへ 90° 回す。
 * shift を渡すと、回したあとの基準点をさらにその分だけずらす(盤の端や重なりを避けるとき)。
 * 配線は動かさない(T203)。opts は movePart と同じ。
 */
export function rotatePart(
  board: BoardState,
  id: string,
  shift: { dx: number; dy: number } = { dx: 0, dy: 0 },
  opts: MoveOptions = {},
): BoardState {
  const part = findPart(board, id);
  if (!part || (part.fixed && !opts.allowFixed)) return board;
  const [cx, cy] = rotateOffset(1, 0, part.rot);
  const rot = ((part.rot + 90) % 360) as Rot;
  const [nx, ny] = rotateOffset(1, 0, rot);
  const rotated: PlacedPart = { ...part, rot, x: part.x + cx - nx + shift.dx, y: part.y + cy - ny + shift.dy };
  return normalizeWires({ ...board, parts: board.parts.map((p) => (p.id === id ? rotated : p)) });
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

/**
 * 部品の種類を同じまとまりの別の種類に替える(T120)。id・位置・向き・配線はそのまま、value・setting・params・timing は消す。
 * 違うまとまり・同じ種類・固定部品なら元の盤面。
 */
export function setPartType(board: BoardState, id: string, type: PartType): BoardState {
  const part = findPart(board, id);
  const family = part ? familyOf(part.type) : null;
  if (!part || part.fixed || part.type === type || family === null || familyOf(type) !== family) return board;
  const { value: _v, setting: _s, params: _p, timing: _t, ...rest } = part;
  return replacePart(board, { ...rest, type });
}

/** adjustable の部品の調整を変える(0〜1、0.001 刻みに丸める)。それ以外の部品・固定部品・同じ値なら元の盤面。 */
export function setPartSetting(board: BoardState, id: string, setting: number): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed || !CATALOG[part.type].adjustable) return board;
  const next = roundSetting(setting);
  if (part.setting === next) return board;
  return replacePart(board, { ...part, setting: next });
}

const sameParams = (a: SourceParams | undefined, b: SourceParams): boolean =>
  a !== undefined && a.wave === b.wave && a.amplitude === b.amplitude && a.hz === b.hz && a.seed === b.seed && a.offset === b.offset && a.phase === b.phase && a.duty === b.duty && a.bits === b.bits && JSON.stringify(a.extra) === JSON.stringify(b.extra) && JSON.stringify(a.mod) === JSON.stringify(b.mod);

/** 信号源・鍵盤の設定(波の形・大きさ・速さ)を変える(T89・T283)。どちらでもない・固定部品・同じ値なら元の盤面。 */
export function setPartParams(board: BoardState, id: string, params: SourceParams): BoardState {
  const part = findPart(board, id);
  if (!part || part.fixed || (part.type !== 'acSource' && part.type !== 'keyboard') || sameParams(part.params, params)) return board;
  return replacePart(board, { ...part, params: { ...params } });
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
    if (Math.abs(f / TIMING_VALID_STEP_S - Math.round(f / TIMING_VALID_STEP_S)) > 1e-9) return `切り替えの時刻は ${TIMING_VALID_STEP_S} 秒の倍数でなければなりません`;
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
  if (!board.wires.some((w) => w.id === id && !w.fixed)) return board;
  return { ...board, wires: board.wires.filter((w) => w.id !== id) };
}

// ---- 検証 ----

const VALUED_TYPES: readonly PartType[] = ['battery', 'resistor', 'capacitor', 'inductor', 'pot', 'varcap', 'zener', 'transformer', 'delay'];

/** 値を持ち、allowedValues で絞れる種類か。 */
export function isValuedType(type: PartType): type is ValuedType {
  return VALUED_TYPES.includes(type);
}

const nearlyEqual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** 問題の日本語メッセージを返す。正しい盤面なら空配列。 */
export function validateBoard(board: BoardState, constraints: BoardConstraints): string[] {
  const { cols, rows, limits, familyLimits, allowedValues, durationS } = constraints;
  const issues: string[] = [];
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;

  for (const part of board.parts) {
    const out = terminalPositions(part).some((t) => !inside(t));
    if (out) issues.push(`${CATALOG[part.type].label}(${part.id})がボードの外にはみ出しています`);
  }
  for (const w of board.wires) {
    if (!inside(w.from) || !inside(w.to)) issues.push(`配線(${w.id})がボードの外にはみ出しています`);
  }

  issues.push(...limitIssues(board, limits, familyLimits));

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
  issues.push(...markerMovesIssues(board, constraints.markers), ...markerOffIssues(board, constraints.markers));
  if (constraints.blackBox) issues.push(...boxAreaIssues(board, constraints.blackBox));
  return issues;
}
