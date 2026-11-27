import { CATALOG, PART_TYPES } from '../board/catalog';
import type { ItemKey } from '../board/items';
import { withFixedParts } from '../board/fixed';
import type { BoardConstraints, BoardState, Marker, PartType, PlacedPart, Rot, StageProbe, ValuedType, Wire } from '../board/model';
import type { NetlistContext } from '../board/netlist';
import type { JudgeSpec } from '../judge/judge';
import type { SpdtEvent, SwitchEvent } from '../sim/types';

export type { StageProbe } from '../board/model';

/** 置き場所の印(T74)。 */
export interface SlotDef {
  type: PartType;
  x: number;
  y: number;
  rot: Rot;
}

export interface StageDef {
  id: number; // 1..
  title: string; // 例: "電池をつなぐ"
  goal: string; // プレイヤーに見せる目標文
  durationS: number;
  dtS?: number; // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4 のどれか。省くと 1e-3
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[]; // OUT など。GND は書かない(ground のレールに展開する)
  ground: { y: number }; // この行のすべての格子点が GND(GND レール)
  fixedParts: PlacedPart[]; // fixed: true
  /** 固定の配線(T74。id は fw1, fw2, …、fixed: true)。reference.wires には入れない */
  fixedWires?: Wire[];
  /** 置き場所の印(T74)。盤に薄い破線の記号を出す。置くのは自由 */
  slots?: SlotDef[];
  probes: StageProbe[];
  /** 種類ごとの上限(書いていない種類は 0 個)。省くと「自由な面」: 電池は 0、ほかの置ける種類は無制限(T50) */
  limits?: Partial<Record<PartType, number>>;
  allowedValues?: Partial<Record<ValuedType, number[]>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };
  debut?: Record<ItemKey, number>; // 初登場で無料支給する品物と個数
  /** 実験室(T72。id 900 だけ)。目標・判定・報酬がなく、allStages() には入らない */
  lab?: true;
  /** 練習の面(T73)。一覧のカードと play のヘッダーに「練習」の札を出す */
  practice?: true;
  coach?: true; // はじめの案内(置く → 線を引く → 出力。T63)。面 1 だけ
  hints: string[]; // 段階ヒント(方針 → 並べ方 → 値の目安。1〜3 個)
  circuitName: string; // クリア後に明かす回路の名前
  reference: BoardState; // 想定解(固定部品は含めない)
}

/** 面の時間刻みとして書ける値 [s] */
export const ALLOWED_DT_S: readonly number[] = [1e-3, 5e-4, 2e-4, 1e-4];

/** スイッチの時刻が面で決まっているか(`switchEvents` がある面)。false なら、部品の timing でプレイヤーが決める(T70)。 */
export function isTimingLocked(stage: Pick<StageDef, 'switchEvents'>): boolean {
  return stage.switchEvents !== undefined;
}

/** `limits` を省いた面(自由な面)か。 */
export function isFreeStage(stage: Pick<StageDef, 'limits'>): boolean {
  return stage.limits === undefined;
}

/** 自由な面の上限: 電池と置けない種類は 0、ほかの置ける種類は Infinity。 */
const FREE_LIMITS: Readonly<Record<PartType, number>> = Object.fromEntries(
  PART_TYPES.map((t) => [t, t !== 'battery' && CATALOG[t].placeable ? Infinity : 0]),
) as Record<PartType, number>;

/** その種類の面の上限。`limits` がある面は書いていない種類が 0、自由な面は FREE_LIMITS。 */
export function typeLimitOf(stage: Pick<StageDef, 'limits'>, type: PartType): number {
  return stage.limits ? (stage.limits[type] ?? 0) : FREE_LIMITS[type];
}

/** `validateBoard` に渡す制約。StageDef は board.cols / board.rows を持つので組み替える。自由な面は全種類の上限を入れる。 */
export function constraintsOf(stage: StageDef): BoardConstraints {
  const c: BoardConstraints = { cols: stage.board.cols, rows: stage.board.rows, limits: stage.limits ?? { ...FREE_LIMITS } };
  if (stage.allowedValues) c.allowedValues = stage.allowedValues;
  c.durationS = stage.durationS;
  return c;
}

const markerCache = new WeakMap<StageDef, Marker[]>();

/**
 * 盤面の関数に渡すマーカーの一覧。`stage.markers` に、GND レールの各格子点の
 * `{ label: 'GND', x, y: ground.y, rail: true }` を足したもの。ステージごとにメモ化する。
 */
export function stageMarkers(stage: StageDef): Marker[] {
  const hit = markerCache.get(stage);
  if (hit) return hit;
  const rail: Marker[] = [];
  for (let x = 0; x < stage.board.cols; x++) rail.push({ label: 'GND', x, y: stage.ground.y, rail: true });
  const out = [...stage.markers, ...rail];
  markerCache.set(stage, out);
  return out;
}

/** `boardToNetlist` に渡す文脈(レールを展開したマーカー込み)。 */
export function netlistContextOf(stage: StageDef): NetlistContext {
  const ctx: NetlistContext = { markers: stageMarkers(stage), probes: stage.probes };
  if (stage.switchEvents) ctx.switchEvents = stage.switchEvents;
  return ctx;
}

/** 盤面に、ステージの固定部品と固定の配線を足す(足りないぶんだけ。T74)。 */
export function withStageFixtures(stage: Pick<StageDef, 'fixedParts' | 'fixedWires'>, board: BoardState): BoardState {
  return withFixedParts(stage.fixedParts, board, stage.fixedWires);
}
