import type { BoardState, GridPoint, PlacedPart, Wire } from './model';

// 固定部品・固定の配線まわりの盤面操作(T74。model.ts が 400 行を超えないように分けた)。

const samePoint = (a: GridPoint, b: GridPoint): boolean => a.x === b.x && a.y === b.y;

/**
 * 部品の端子が移った分だけ、旧端子位置にあった配線の端点を動かす。
 * 固定の配線は動かさない(部品だけが離れる)。
 */
export function followTerminals(
  wires: Wire[],
  before: { x: number; y: number }[],
  after: { x: number; y: number }[],
): Wire[] {
  const remap = (p: GridPoint): GridPoint => {
    const i = before.findIndex((q) => samePoint(q, p));
    return i < 0 ? p : { x: after[i].x, y: after[i].y };
  };
  return wires.map((w) => (w.fixed ? w : { ...w, from: remap(w.from), to: remap(w.to) }));
}

/**
 * 長さ 0 の配線と、同じ 2 点を結ぶ配線(逆向きも)の 2 本目以降を消す。固定の配線は消さない。
 * 何も消さなければ同じ参照を返す。
 */
export function normalizeWires(board: BoardState): BoardState {
  const seen = new Set<string>();
  const wires = board.wires.filter((w) => {
    if (w.fixed) return true;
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

/** 固定部品と固定の配線だけ残して全消去する。動かした固定部品・OUT の位置(markerMoves)は残す(T87)。 */
export function clearBoard(board: BoardState): BoardState {
  return { ...board, parts: board.parts.filter((p) => p.fixed), wires: board.wires.filter((w) => w.fixed) };
}

/** 盤面に固定部品・固定の配線を足す(同じ id がすでにあれば重ねない)。固定のものは先頭に入る。 */
export function withFixedParts(fixedParts: PlacedPart[], board: BoardState, fixedWires: Wire[] = []): BoardState {
  const have = new Set(board.parts.map((p) => p.id));
  const missing = fixedParts.filter((p) => !have.has(p.id)).map((p) => ({ ...p, fixed: true }));
  const haveW = new Set(board.wires.map((w) => w.id));
  const missingW = fixedWires.filter((w) => !haveW.has(w.id)).map((w): Wire => ({ ...w, fixed: true }));
  if (missing.length === 0 && missingW.length === 0) return board;
  return { ...board, parts: [...missing, ...board.parts], wires: [...missingW, ...board.wires] };
}

/** 固定の配線を取り除く(セーブから読むとき。ステージ側の固定の配線を付け直すため)。 */
export function withoutFixedWires(board: BoardState): BoardState {
  return board.wires.some((w) => w.fixed) ? { ...board, wires: board.wires.filter((w) => !w.fixed) } : board;
}
