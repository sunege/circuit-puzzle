import type { BoardState, GridPoint, Marker } from '../board/model';
import { CELL } from './board/geometry';
import { hitPart, isBigShaped } from './placement';
import { branchPoints, connectionPoints, hitConnection, hitFixedWire, hitWire } from './wiring';

// 盤面を押したときに「何を押したか」を決める純粋な計算。DOM には触れない。

/** 接続点と部品の本体の両方に当たるとき、接続点を選ぶ距離(マス)。 */
export const POINT_PRIORITY_CELLS = 0.35;
/** ダブルタップとみなす間隔(ms)。 */
export const DOUBLE_TAP_MS = 300;

export type HitTarget =
  | { kind: 'point'; point: GridPoint }
  | { kind: 'part'; id: string }
  /** branch は、押した位置の近くにある、その配線の途中の格子点(ここからドラッグすると分岐を引ける)。 */
  | { kind: 'wire'; id: string; branch: GridPoint | null }
  | { kind: 'none' };

/**
 * 押した位置の対象。優先順位:
 * - 選択中の部品の本体の上 → 部品(接続点より優先)
 * - 接続点と部品の本体の両方 → 接続点まで 0.35 マス以内なら接続点、そうでなければ部品
 * - 接続点 → 部品の本体 → 配線(配線の途中の格子点の近くなら、分岐の始点 `branch` も返す)
 * 部品を置くために選んでいる間(armed)は接続点を扱わない。固定部品は movable に入るもの(動かせる電源。T88)だけ部品として当たる。
 */
export function pickTarget(
  board: BoardState,
  markers: readonly Marker[],
  wx: number,
  wy: number,
  scale: number,
  opts: { selectedId: string | null; armed: boolean; movable?: ReadonlySet<string> },
): HitTarget {
  const point = opts.armed ? null : hitConnection(connectionPoints(board, markers), wx, wy, scale);
  const partId = hitPart(board, wx, wy, scale, opts.movable ?? false);
  // 2 端子でない大きい部品(T204)は端子も枠の中なので、選択中でも端子の近くは接続点を優先する
  const bigSelected = partId !== null && partId === opts.selectedId && isBigShaped(board.parts.find((p) => p.id === partId)!.type);
  const nearPoint = bigSelected && point !== null && Math.hypot(wx - point.x * CELL, wy - point.y * CELL) <= CELL * POINT_PRIORITY_CELLS;
  if (partId && ((partId === opts.selectedId && !nearPoint) || !point)) return { kind: 'part', id: partId };
  if (point) {
    if (partId && Math.hypot(wx - point.x * CELL, wy - point.y * CELL) > CELL * POINT_PRIORITY_CELLS) {
      return { kind: 'part', id: partId };
    }
    return { kind: 'point', point };
  }
  const wireId = hitWire(board, wx, wy, scale);
  if (!wireId) {
    // 固定の配線は選べない。ただし途中の格子点からは配線を引き始められる(接続点と同じ扱い。T74)
    if (!opts.armed && hitFixedWire(board, wx, wy, scale)) {
      const from = hitConnection(branchPoints(board), wx, wy, scale);
      if (from) return { kind: 'point', point: from };
    }
    return { kind: 'none' };
  }
  const branch = opts.armed ? null : hitConnection(branchPoints(board), wx, wy, scale);
  return { kind: 'wire', id: wireId, branch };
}

/** 直前のタップ(同じ部品・300 ms 以内)に続く 2 回目なら true。 */
export function isDoubleTap(prev: { id: string; time: number } | null, id: string, now: number): boolean {
  return prev !== null && prev.id === id && now - prev.time <= DOUBLE_TAP_MS;
}
