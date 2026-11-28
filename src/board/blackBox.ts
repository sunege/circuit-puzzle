import type { BoardState, GridPoint, PlacedPart } from './model';
import { bodyPositions, terminalPositions } from './shape';

// ブラックボックスの箱の範囲(T106)。盤面の側の純粋な検査。面のことは知らない(箱の中身は stages/blackBox.ts)。

/** 箱の範囲: 格子点 x..x+w−1 × y..y+h−1 の長方形と、縁の端子の点(番号 1, 2, … の順)。 */
export interface BoxArea {
  x: number;
  y: number;
  w: number;
  h: number;
  terminals: GridPoint[];
}

/** 盤面に足した箱の部品・配線の id の頭(プレイヤーの p1・w1 や固定の fw1 と重ならない)。 */
export const BOX_ID_PREFIX = 'box-';
export const BOX_INSIDE = '箱の中には置けません';

export const isBoxId = (id: string): boolean => id.startsWith(BOX_ID_PREFIX);

/** 箱の長方形(縁を含む)の中の点か。 */
export function inBoxRect(box: BoxArea, p: GridPoint): boolean {
  return p.x >= box.x && p.x < box.x + box.w && p.y >= box.y && p.y < box.y + box.h;
}

/** 箱の端子の番号(1 から)。端子でなければ 0。 */
export function boxTerminalNo(box: BoxArea, p: GridPoint): number {
  return box.terminals.findIndex((t) => t.x === p.x && t.y === p.y) + 1;
}

/** プレイヤーが使えない点か: 箱の長方形の中で、端子の点ではない。 */
export function boxBlocks(box: BoxArea, p: GridPoint): boolean {
  return inBoxRect(box, p) && boxTerminalNo(box, p) === 0;
}

/** 線分の上の格子点(両端を含む)。 */
export function segmentPoints(from: GridPoint, to: GridPoint): GridPoint[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const n = gcd(Math.abs(dx), Math.abs(dy));
  if (n === 0) return [{ x: from.x, y: from.y }];
  const out: GridPoint[] = [];
  for (let i = 0; i <= n; i++) out.push({ x: from.x + (dx / n) * i, y: from.y + (dy / n) * i });
  return out;
}

/** 部品を置けない理由(本体が箱の長方形に入る・端子が端子以外の箱の点にある)。置けるなら null。 */
export function partBoxProblem(box: BoxArea | undefined, part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>): string | null {
  if (!box) return null;
  if (bodyPositions(part).some((p) => inBoxRect(box, p))) return BOX_INSIDE;
  return terminalPositions(part).some((p) => boxBlocks(box, p)) ? BOX_INSIDE : null;
}

/** 配線を引けない理由(線分の格子点が端子以外の箱の点を通る)。引けるなら null。 */
export function wireBoxProblem(box: BoxArea | undefined, from: GridPoint, to: GridPoint): string | null {
  if (!box) return null;
  return segmentPoints(from, to).some((p) => boxBlocks(box, p)) ? BOX_INSIDE : null;
}

/** validateBoard から: 箱の部品・配線(id が box-)を除いて、箱の中に置いた物があれば 1 件。 */
export function boxAreaIssues(board: BoardState, box: BoxArea): string[] {
  const bad =
    board.parts.some((p) => !isBoxId(p.id) && partBoxProblem(box, p) !== null) ||
    board.wires.some((w) => !isBoxId(w.id) && wireBoxProblem(box, w.from, w.to) !== null);
  return bad ? [BOX_INSIDE] : [];
}
