import { removePart } from '../../board/model';
import type { BoardState } from '../../board/model';
import { hitWire } from '../wiring';
import { CELL, partBox } from './geometry';
import type { Rect } from './geometry';

// まとめて選んだもの(範囲選択・つながった配線)の純粋な計算。DOM には触れない。

/** まとめて選んだ部品と配線の id。 */
export interface MultiSelection {
  parts: string[];
  wires: string[];
}

const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** 長方形(ワールド座標)に完全に入った、固定でない部品と配線。 */
export function selectInRect(board: BoardState, rect: Rect): MultiSelection {
  const parts = board.parts
    .filter((p) => {
      if (p.fixed) return false;
      const b = partBox(p);
      return inside(rect, b.x, b.y) && inside(rect, b.x + b.w, b.y + b.h);
    })
    .map((p) => p.id);
  const wires = board.wires
    .filter((w) => !w.fixed && inside(rect, w.from.x * CELL, w.from.y * CELL) && inside(rect, w.to.x * CELL, w.to.y * CELL))
    .map((w) => w.id);
  return { parts, wires };
}

export const isEmptySelection = (m: MultiSelection): boolean => m.parts.length === 0 && m.wires.length === 0;

/** 盤面にまだある id だけに絞る。全部なくなったら null。変わらなければ同じ参照。 */
export function pruneSelection(board: BoardState, m: MultiSelection): MultiSelection | null {
  const parts = m.parts.filter((id) => board.parts.some((p) => p.id === id && !p.fixed));
  const wires = m.wires.filter((id) => board.wires.some((w) => w.id === id && !w.fixed));
  if (parts.length === m.parts.length && wires.length === m.wires.length) return m;
  return parts.length + wires.length === 0 ? null : { parts, wires };
}

/** 選んだ部品と配線をまとめて消した盤面(履歴 1 件分)。何も消えなければ同じ参照。 */
export function removeSelection(board: BoardState, m: MultiSelection): BoardState {
  let next = board;
  for (const id of m.parts) next = removePart(next, id);
  const wires = new Set(m.wires);
  if (wires.size > 0 && next.wires.some((w) => wires.has(w.id) && !w.fixed)) next = { ...next, wires: next.wires.filter((w) => w.fixed || !wires.has(w.id)) };
  return next;
}

/** 配線の id の集合だけを消した盤面。何も消えなければ同じ参照。 */
export const removeWires = (board: BoardState, ids: Iterable<string>): BoardState => removeSelection(board, { parts: [], wires: [...ids] });

/** 選んだものを囲む長方形(ワールド座標)。空なら null。 */
export function selectionBounds(board: BoardState, m: MultiSelection): Rect | null {
  const rects: Rect[] = [];
  for (const id of m.parts) {
    const p = board.parts.find((q) => q.id === id);
    if (p) rects.push(partBox(p));
  }
  for (const id of m.wires) {
    const w = board.wires.find((q) => q.id === id);
    if (w) {
      const x = Math.min(w.from.x, w.to.x) * CELL;
      const y = Math.min(w.from.y, w.to.y) * CELL;
      rects.push({ x, y, w: Math.abs(w.from.x - w.to.x) * CELL, h: Math.abs(w.from.y - w.to.y) * CELL });
    }
  }
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** 2 点を向かい合う角とする長方形。 */
export function rectFromPoints(a: { x: number; y: number }, b: { x: number; y: number }): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

/** 指が from から to へ動く間に通った配線の id(速く動かしても飛ばさないよう、画面上 6 px ごとに調べる。当たり判定は hitWire)。 */
export function wiresAlong(board: BoardState, from: { x: number; y: number }, to: { x: number; y: number }, scale: number): string[] {
  const steps = Math.max(1, Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) * scale) / 6));
  const ids = new Set<string>();
  for (let i = 1; i <= steps; i++) {
    const id = hitWire(board, from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps, scale);
    if (id) ids.add(id);
  }
  return [...ids];
}
