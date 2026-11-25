import { CATALOG, PART_TYPES } from '../board/catalog';
import { placementConflict } from '../board/layout';
import { addPart, movePart, rotatePart, terminalPositions } from '../board/model';
import type { BoardState, PartType, PlacedPart } from '../board/model';
import { placeableCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import type { StageDef } from '../stages/types';
import { CELL, rotatePx } from './board/geometry';

// 盤面の編集で使う純粋な計算。DOM には触れない。

type StageLike = Pick<StageDef, 'board' | 'limits' | 'allowedValues'> & { ground?: StageDef['ground'] };

/** 部品の本体(端子を除く中央部)の当たり判定の、中心からの半長(ワールド px)。端子は ±40 にある。 */
const BODY_HALF_LENGTH = 24;
/** 当たり判定の半幅の下限(ワールド px)と、画面上の最小の半幅(px)。画面上で 44 px 以上にする。 */
const BODY_MIN_HALF_WIDTH = 16;
const TAP_HALF_SCREEN_PX = 22;

/** 盤面に置いてある数(固定部品は数えない)。 */
export function placedCount(board: BoardState, type: PartType): number {
  return board.parts.filter((p) => p.type === type && !p.fixed).length;
}

/**
 * あと何個置けるか。save があれば「min(面の上限, 手持ち) − 置いた数」(placeableCount)、
 * なければ「面の上限 − 置いた数」。
 */
export function availableCount(stage: StageLike, board: BoardState, type: PartType, save?: SaveData): number {
  const used = placedCount(board, type);
  if (save) return placeableCount(save, stage, type, used);
  return Math.max(0, (stage.limits[type] ?? 0) - used);
}

/** 置けるか(ok)、面の上限で置けない(stageLimit)、手持ち不足で置けない(inventory)。 */
export type AvailabilityReason = 'ok' | 'stageLimit' | 'inventory';

/**
 * その種類をあと置けるか、置けないなら理由は何か。
 * 置いた数が面の上限に達していれば「面の上限」(買い足しても増えない)、そうでなく手持ちが足りなければ「手持ち不足」。
 */
export function availabilityReason(save: SaveData, stage: StageLike, board: BoardState, type: PartType): AvailabilityReason {
  if (availableCount(stage, board, type, save) > 0) return 'ok';
  return placedCount(board, type) >= (stage.limits[type] ?? 0) ? 'stageLimit' : 'inventory';
}

/** トレイに並べる部品の種類(面の limits にあり、プレイヤーが置けるもの)。 */
export function trayTypes(stage: StageLike): PartType[] {
  return PART_TYPES.filter((t) => CATALOG[t].placeable && (stage.limits[t] ?? 0) > 0);
}

/** 置いた直後の値。値を持たない部品は undefined。 */
export function defaultValueFor(stage: StageLike, type: PartType): number | undefined {
  switch (type) {
    case 'battery':
      return stage.allowedValues?.battery?.[0] ?? CATALOG.battery.defaultValue;
    case 'resistor':
      return stage.allowedValues?.resistor?.[0] ?? 1000;
    case 'capacitor':
      return stage.allowedValues?.capacitor?.[0] ?? 1e-4; // 100 µF(CAPACITOR_VALUES の要素と同じ数)
    default:
      return undefined;
  }
}

/** 端子がすべて盤面の中にあるか。 */
export function insideBoard(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>, cols: number, rows: number): boolean {
  return terminalPositions(part).every((t) => t.x >= 0 && t.x < cols && t.y >= 0 && t.y < rows);
}

/** ワールド座標の点を、部品の基準点にするべき格子点へ丸める。部品の中央(基準点から 1 マス右)が点に来る。 */
export function snapPlacement(wx: number, wy: number): { x: number; y: number } {
  return { x: Math.round(wx / CELL - 1), y: Math.round(wy / CELL) };
}

/** 置く・動かす・回す操作の結果。できなければ理由(UI に出す日本語)。 */
export type EditResult = { ok: true; board: BoardState } | { ok: false; reason: string };

const fail = (reason: string): EditResult => ({ ok: false, reason });
const REASON_OUTSIDE = '盤面の外には置けません';
const REASON_ROTATE_OUTSIDE = '回せません(盤面の外)';
const REASON_LIMIT = 'これ以上は置けません';

/** 置けるか調べて、置けたら部品を足した盤面を返す。 */
export function placeCheck(
  board: BoardState,
  stage: StageLike,
  type: PartType,
  x: number,
  y: number,
  save?: SaveData,
): EditResult {
  if (!CATALOG[type].placeable) return fail('この部品は置けません');
  if (availableCount(stage, board, type, save) <= 0) return fail(REASON_LIMIT);
  if (!insideBoard({ type, x, y, rot: 0 }, stage.board.cols, stage.board.rows)) return fail(REASON_OUTSIDE);
  const conflict = placementConflict(board, { type, x, y, rot: 0 }, undefined, stage.ground?.y);
  if (conflict) return fail(conflict);
  const value = defaultValueFor(stage, type);
  return { ok: true, board: addPart(board, value === undefined ? { type, x, y } : { type, x, y, value }) };
}

/** 置けなければ(盤面の外・上限超え・重なり)null。置けたら部品を足した盤面。 */
export function tryPlace(
  board: BoardState,
  stage: StageLike,
  type: PartType,
  x: number,
  y: number,
  save?: SaveData,
): BoardState | null {
  const r = placeCheck(board, stage, type, x, y, save);
  return r.ok ? r.board : null;
}

/** 動かせるか調べる。同じ位置なら同じ盤面を返す。 */
export function moveCheck(board: BoardState, stage: StageLike, id: string, x: number, y: number): EditResult {
  const part = board.parts.find((p) => p.id === id);
  if (!part || part.fixed) return fail('動かせません');
  if (!insideBoard({ ...part, x, y }, stage.board.cols, stage.board.rows)) return fail(REASON_OUTSIDE);
  const next = movePart(board, id, x, y);
  if (next === board) return { ok: true, board };
  const conflict = placementConflict(next, { ...part, x, y }, id, stage.ground?.y);
  return conflict ? fail(conflict) : { ok: true, board: next };
}

/** 動かせなければ(盤面の外・固定部品・部品なし・重なり)null。同じ位置なら同じ盤面を返す。 */
export function tryMove(board: BoardState, stage: StageLike, id: string, x: number, y: number): BoardState | null {
  const r = moveCheck(board, stage, id, x, y);
  return r.ok ? r.board : null;
}

/**
 * 回し直すときに基準点をずらす候補。ずらさない (0,0) が最初で、あとはマンハッタン距離 1 → 2 の順。
 * 同じ距離では 上・右・下・左 の順(距離 2 は 真上から時計回り)。
 */
export const ROTATE_SHIFTS: readonly { dx: number; dy: number }[] = [
  { dx: 0, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: -2 },
  { dx: 1, dy: -1 },
  { dx: 2, dy: 0 },
  { dx: 1, dy: 1 },
  { dx: 0, dy: 2 },
  { dx: -1, dy: 1 },
  { dx: -2, dy: 0 },
  { dx: -1, dy: -1 },
];

/**
 * 中心を軸に 90° 回せるか調べる。回した位置が盤の外に出る・ほかと重なるときは、
 * 基準点を `ROTATE_SHIFTS` の順にずらして、置ける最初の位置で回す。どれもだめなら理由を返す。
 */
export function rotateCheck(board: BoardState, stage: StageLike, id: string): EditResult {
  const part = board.parts.find((p) => p.id === id);
  if (!part || part.fixed) return fail('回せません');
  let reason = REASON_ROTATE_OUTSIDE;
  for (const shift of ROTATE_SHIFTS) {
    const next = rotatePart(board, id, shift);
    const turned = next.parts.find((p) => p.id === id);
    if (!turned) continue;
    if (!insideBoard(turned, stage.board.cols, stage.board.rows)) continue;
    const conflict = placementConflict(next, turned, id, stage.ground?.y);
    if (!conflict) return { ok: true, board: next };
    reason = conflict; // 盤の中に収まる候補があるのに重なるときは、重なりを理由にする
  }
  return fail(reason);
}

/** 90° 回す。固定部品・部品なし、どこへずらしても置けないなら null。 */
export function tryRotate(board: BoardState, stage: StageLike, id: string): BoardState | null {
  const r = rotateCheck(board, stage, id);
  return r.ok ? r.board : null;
}

/**
 * ワールド座標 (wx, wy) にある、選べる部品(固定部品を除く)の id。なければ null。
 * 当たり判定は部品の本体(端子の間の中央部)だけ。端子の上は配線(T12)に空けておく。
 * 重なっていれば中心に近い方を返す。scale は盤面の拡大率で、画面上の幅が 44 px 以上になるよう広げる。
 */
export function hitPart(board: BoardState, wx: number, wy: number, scale: number): string | null {
  const halfWidth = Math.max(BODY_MIN_HALF_WIDTH, TAP_HALF_SCREEN_PX / scale);
  let best: { id: string; d: number } | null = null;
  for (const part of board.parts) {
    if (part.fixed) continue;
    const [cx, cy] = rotatePx(CELL, 0, part.rot);
    const dx = wx - (part.x * CELL + cx);
    const dy = wy - (part.y * CELL + cy);
    const [ux, uy] = rotatePx(1, 0, part.rot);
    const along = dx * ux + dy * uy;
    const across = -dx * uy + dy * ux;
    if (Math.abs(along) > BODY_HALF_LENGTH || Math.abs(across) > halfWidth) continue;
    const d = Math.hypot(dx, dy);
    if (!best || d <= best.d) best = { id: part.id, d };
  }
  return best ? best.id : null;
}
