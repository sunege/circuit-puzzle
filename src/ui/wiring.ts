import { wireBlocked, wireGridPoints, wireInteriorPoints } from '../board/layout';
import { addWire, terminalPositions } from '../board/model';
import type { BoardState, GridPoint, Marker } from '../board/model';
import type { StageDef } from '../stages/types';
import { wireBoxProblem } from '../board/blackBox';
import type { BoxArea } from '../board/blackBox';
import { CELL } from './board/geometry';

// 配線の編集で使う純粋な計算。DOM には触れない。

type StageLike = Pick<StageDef, 'board' | 'blackBox'>;

/** 指を離した位置から、この半径(マス)以内で最も近い接続点につなぐ。 */
export const SNAP_RADIUS_CELLS = 0.6;
/** 画面上の最小のタップ半径(px)。44 px 以上の当たりにする。 */
const TAP_HALF_SCREEN_PX = 22;

const samePoint = (a: GridPoint, b: GridPoint): boolean => a.x === b.x && a.y === b.y;

/**
 * 接続点 = 部品(固定部品も含む)の端子、マーカー、既存の配線の端点。重複は除く。
 * 順序は 端子 → マーカー → 配線の端点。
 */
export function connectionPoints(board: BoardState, markers: readonly Marker[]): GridPoint[] {
  const out: GridPoint[] = [];
  const add = (p: GridPoint): void => {
    if (!out.some((q) => samePoint(q, p))) out.push({ x: p.x, y: p.y });
  };
  for (const part of board.parts) for (const t of terminalPositions(part)) add(t);
  for (const m of markers) add(m);
  for (const w of board.wires) {
    add(w.from);
    add(w.to);
  }
  return out;
}

/** ワールド座標 (wx, wy) に最も近い接続点。radiusPx(ワールド px)以内になければ null。 */
export function nearestPoint(points: readonly GridPoint[], wx: number, wy: number, radiusPx: number): GridPoint | null {
  let best: { p: GridPoint; d: number } | null = null;
  for (const p of points) {
    const d = Math.hypot(wx - p.x * CELL, wy - p.y * CELL);
    if (d <= radiusPx && (!best || d < best.d)) best = { p, d };
  }
  return best ? best.p : null;
}

/** 配線を始める接続点の当たり判定。画面上で半径 22 px(= 44 px 四方)以上にする。 */
export function hitConnection(points: readonly GridPoint[], wx: number, wy: number, scale: number): GridPoint | null {
  return nearestPoint(points, wx, wy, Math.max(CELL * 0.4, TAP_HALF_SCREEN_PX / scale));
}

/** 指を離した位置の吸着先。半径 0.6 マス以内で最も近い接続点。 */
export function snapConnection(points: readonly GridPoint[], wx: number, wy: number): GridPoint | null {
  return nearestPoint(points, wx, wy, CELL * SNAP_RADIUS_CELLS);
}

/** 配線できなければ(同じ点・同じ 2 点を結ぶ配線がある・盤面の外)null。できれば配線を足した盤面。 */
export function tryWire(board: BoardState, stage: StageLike, from: GridPoint, to: GridPoint): BoardState | null {
  if (samePoint(from, to)) return null;
  const { cols, rows } = stage.board;
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;
  if (!inside(from) || !inside(to)) return null;
  const dup = board.wires.some(
    (w) => (samePoint(w.from, from) && samePoint(w.to, to)) || (samePoint(w.from, to) && samePoint(w.to, from)),
  );
  if (dup) return null;
  return addWire(board, from, to);
}

/** 既存の配線の途中の格子点(分岐を引き出せる点)。重複なし。 */
export function branchPoints(board: BoardState): GridPoint[] {
  const out: GridPoint[] = [];
  for (const w of board.wires) {
    for (const p of wireInteriorPoints(w)) if (!out.some((q) => samePoint(q, p))) out.push(p);
  }
  return out;
}

/** 配線を引く向き。横が先なら 'h'(曲がり角は (終点x, 始点y))、縦が先なら 'v'(曲がり角は (始点x, 終点y))。 */
export type WireAxis = 'h' | 'v';
/** ドラッグを始めて、この距離(マス)動いた向きを「最初の向き」とする。 */
export const AXIS_LEAD_CELLS = 0.5;

/** 押した位置 (sx, sy) から指が (wx, wy) まで動いたとき、最初に 0.5 マス動いた向き。まだなら null。 */
export function leadAxis(sx: number, sy: number, wx: number, wy: number): WireAxis | null {
  const dx = Math.abs(wx - sx);
  const dy = Math.abs(wy - sy);
  if (Math.max(dx, dy) < CELL * AXIS_LEAD_CELLS) return null;
  return dx >= dy ? 'h' : 'v';
}

/**
 * 配線の終点。指の位置から 0.6 マス以内に接続点があればそれ、なければ最も近い格子点。
 * 盤の外なら null。
 */
export function wireTarget(
  points: readonly GridPoint[],
  wx: number,
  wy: number,
  cols: number,
  rows: number,
): GridPoint | null {
  const snapped = snapConnection(points, wx, wy);
  if (snapped) return snapped;
  const p = { x: Math.round(wx / CELL), y: Math.round(wy / CELL) };
  return p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows ? p : null;
}

export interface Segment {
  from: GridPoint;
  to: GridPoint;
}

/** from から to への縦横の線分。x も y も違うときは L 字の 2 本(曲がり角は axis で決める)。同じ点なら空。 */
export function planWire(from: GridPoint, to: GridPoint, axis: WireAxis): Segment[] {
  if (samePoint(from, to)) return [];
  if (from.x === to.x || from.y === to.y) return [{ from, to }];
  const corner = axis === 'h' ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  return [
    { from, to: corner },
    { from: corner, to },
  ];
}

/** 部品の本体の点を通る・終わる線分(box があれば、ブラックボックスの中を通る線分も。T106)が 1 本でもあれば true(プレビューを赤にして、作らない)。 */
export function planBlocked(board: BoardState, plan: readonly Segment[], box?: BoxArea): boolean {
  return plan.some((seg) => wireBlocked(board, seg.from, seg.to) || wireBoxProblem(box, seg.from, seg.to) !== null);
}

/**
 * from から to へ縦横の配線を足す。L 字は 2 本を 1 回の操作で足す。
 * すでに同じ 2 点を結ぶ配線がある区間は足さない(片方だけ重複ならもう片方だけ足す)。
 * 足すものがない・盤面の外・部品の本体の点を通る/終わるときは null。
 */
export function tryWirePath(board: BoardState, stage: StageLike, from: GridPoint, to: GridPoint, axis: WireAxis): BoardState | null {
  const plan = planWire(from, to, axis);
  if (plan.length === 0 || planBlocked(board, plan, stage.blackBox)) return null;
  let next = board;
  let added = false;
  for (const seg of plan) {
    const r = tryWire(next, stage, seg.from, seg.to);
    if (r) {
      next = r;
      added = true;
    } else if (!isDuplicate(next, seg.from, seg.to)) {
      return null; // 盤面の外
    }
  }
  return added ? next : null;
}

function isDuplicate(board: BoardState, from: GridPoint, to: GridPoint): boolean {
  return board.wires.some(
    (w) => (samePoint(w.from, from) && samePoint(w.to, to)) || (samePoint(w.from, to) && samePoint(w.to, from)),
  );
}

/** 点 (px, py) から線分 (ax, ay)-(bx, by) までの距離。 */
export function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function hitWireWhere(board: BoardState, wx: number, wy: number, scale: number, fixed: boolean): string | null {
  const reach = Math.max(8, TAP_HALF_SCREEN_PX / scale);
  let best: { id: string; d: number } | null = null;
  for (const w of board.wires) {
    if (Boolean(w.fixed) !== fixed) continue;
    const d = distanceToSegment(wx, wy, w.from.x * CELL, w.from.y * CELL, w.to.x * CELL, w.to.y * CELL);
    if (d <= reach && (!best || d < best.d)) best = { id: w.id, d };
  }
  return best ? best.id : null;
}

/** ワールド座標にある配線の id(固定の配線は除く)。重なっていれば最も近いもの。画面上の幅が 44 px 以上になるよう広げる。 */
export function hitWire(board: BoardState, wx: number, wy: number, scale: number): string | null {
  return hitWireWhere(board, wx, wy, scale, false);
}

/** ワールド座標にある固定の配線の id。選べないが、途中の点から配線を引き始める当たりに使う(T74)。 */
export function hitFixedWire(board: BoardState, wx: number, wy: number, scale: number): string | null {
  return hitWireWhere(board, wx, wy, scale, true);
}

/**
 * `wireId` の配線と、配線どうしの接続でつながっている配線の id(その配線を含む。盤面の順)。
 * つながり = 一方の端点が、もう一方の配線の通る格子点(端点か途中。T22 の規則)にあること。
 * 途中どうしの交差はつながらない。部品の端子・GND レールの点は越えない(そこでは配線どうしをつなげない)。
 * `wireId` がなければ空。
 */
export function connectedWires(board: BoardState, markers: readonly Marker[], wireId: string): string[] {
  const start = board.wires.findIndex((w) => w.id === wireId && !w.fixed);
  if (start < 0) return [];
  const rail = new Set(markers.filter((m) => m.rail).map((m) => `${m.x},${m.y}`));
  const key = (p: GridPoint): string => `${p.x},${p.y}`;
  const points = board.wires.map((w) => new Set(wireGridPoints(w).map(key)));
  const linked = (a: number, b: number): boolean => {
    for (const p of [board.wires[a].from, board.wires[a].to]) {
      if (!rail.has(key(p)) && points[b].has(key(p))) return true;
    }
    return false;
  };
  const seen = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const a = queue.pop() as number;
    for (let b = 0; b < board.wires.length; b++) {
      if (!seen.has(b) && (linked(a, b) || linked(b, a))) {
        seen.add(b);
        queue.push(b);
      }
    }
  }
  return board.wires.filter((w, i) => seen.has(i) && !w.fixed).map((w) => w.id);
}
