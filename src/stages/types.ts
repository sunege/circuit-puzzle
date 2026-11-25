import type { ItemKey } from '../board/items';
import type { BoardConstraints, BoardState, Marker, PartType, PlacedPart, StageProbe } from '../board/model';
import type { NetlistContext } from '../board/netlist';
import type { JudgeSpec } from '../judge/judge';
import type { SpdtEvent, SwitchEvent } from '../sim/types';

export type { StageProbe } from '../board/model';

export interface StageDef {
  id: number; // 1..10
  title: string; // 例: "電池をつなぐ"
  goal: string; // プレイヤーに見せる目標文
  durationS: number;
  dtS?: number; // 時間刻み [s]。1e-3・5e-4・2e-4・1e-4 のどれか。省くと 1e-3
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[]; // OUT など。GND は書かない(ground のレールに展開する)
  ground: { y: number }; // この行のすべての格子点が GND(GND レール)
  fixedParts: PlacedPart[]; // fixed: true
  probes: StageProbe[];
  limits: Partial<Record<PartType, number>>; // 書いていない種類は 0 個
  allowedValues?: Partial<Record<'battery' | 'resistor' | 'capacitor', number[]>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };
  debut?: Record<ItemKey, number>; // 初登場で無料支給する品物と個数
  hints: string[]; // 段階ヒント(方針 → 並べ方 → 値の目安。1〜3 個)
  circuitName: string; // クリア後に明かす回路の名前
  reference: BoardState; // 想定解(固定部品は含めない)
}

/** 面の時間刻みとして書ける値 [s] */
export const ALLOWED_DT_S: readonly number[] = [1e-3, 5e-4, 2e-4, 1e-4];

/** `validateBoard` に渡す制約。StageDef は board.cols / board.rows を持つので組み替える。 */
export function constraintsOf(stage: StageDef): BoardConstraints {
  const c: BoardConstraints = { cols: stage.board.cols, rows: stage.board.rows, limits: stage.limits };
  if (stage.allowedValues) c.allowedValues = stage.allowedValues;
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
