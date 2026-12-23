import { isLatchType } from './latches';
import { bodyPositions, terminalPositions } from './model';
import type { BoardState, GridPoint, Marker, PlacedPart, Wire } from './model';

// 部品の重なりの判定など、盤面の幾何の純粋な計算。

type PartShape = Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>;

const key = (p: GridPoint): string => `${p.x},${p.y}`;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** 配線が通る格子点(両端を含む)。斜めの配線は、線分上にある格子点だけ。 */
export function wireGridPoints(wire: Pick<Wire, 'from' | 'to'>): GridPoint[] {
  const dx = wire.to.x - wire.from.x;
  const dy = wire.to.y - wire.from.y;
  const n = gcd(Math.abs(dx), Math.abs(dy));
  if (n === 0) return [{ x: wire.from.x, y: wire.from.y }];
  const out: GridPoint[] = [];
  for (let i = 0; i <= n; i++) out.push({ x: wire.from.x + (dx / n) * i, y: wire.from.y + (dy / n) * i });
  return out;
}

export const CONFLICT_PART = 'ほかの部品と重なります';
export const CONFLICT_WIRE = '配線と重なります';
export const CONFLICT_RAIL = 'GND レールの上には部品の本体を置けません';

/**
 * 部品 `part` を board に置いたとき(または動かしたり回したりした結果の位置にあるとき)の重なりの理由。
 * なければ null。board に同じ id の部品が入っていても `ignoreId` で外せる。
 * - 本体の点が、他の部品の本体の点か端子と同じ → 部品どうし
 * - 端子が、他の部品の本体の点と同じ → 部品どうし
 * - 本体の点が、配線の通る格子点(端点を含む)にある → 配線
 * - 本体の点が、GND レールの行(`groundY`)にある → レール(端子をレールに置くのは許す)
 * 固定部品も相手に含める。端子どうしが同じ点になるのは接続なので許す。
 */
export function placementConflict(
  board: BoardState,
  part: PartShape,
  ignoreId?: string,
  groundY?: number,
): string | null {
  if (groundY !== undefined && bodyPositions(part).some((p) => p.y === groundY)) return CONFLICT_RAIL;
  const body = bodyPositions(part).map(key);
  const terms = terminalPositions(part).map(key);
  for (const other of board.parts) {
    if (other.id === ignoreId) continue;
    const otherBody = new Set(bodyPositions(other).map(key));
    const otherTerms = terminalPositions(other).map(key);
    if (body.some((k) => otherBody.has(k) || otherTerms.includes(k))) return CONFLICT_PART;
    if (terms.some((k) => otherBody.has(k))) return CONFLICT_PART;
  }
  const bodySet = new Set(body);
  for (const w of board.wires) {
    if (wireGridPoints(w).some((p) => bodySet.has(key(p)))) return CONFLICT_WIRE;
  }
  return null;
}

/** 2 つ以上の部品の端子が同じ点に集まっている点(接続の●を描く場所)。 */
export function terminalJunctions(board: BoardState): GridPoint[] {
  const count = new Map<string, { p: GridPoint; n: number }>();
  for (const part of board.parts) {
    for (const t of terminalPositions(part)) {
      const k = key(t);
      const e = count.get(k);
      if (e) e.n++;
      else count.set(k, { p: { x: t.x, y: t.y }, n: 1 });
    }
  }
  return [...count.values()].filter((e) => e.n >= 2).map((e) => e.p);
}

/** 配線の途中の格子点(両端を除く)。 */
export function wireInteriorPoints(wire: Pick<Wire, 'from' | 'to'>): GridPoint[] {
  return wireGridPoints(wire).slice(1, -1);
}

/** 線分 from-to が、どれかの部品の本体の点を通る・本体の点で終わるなら true(その線は作れない)。 */
export function wireBlocked(board: BoardState, from: GridPoint, to: GridPoint): boolean {
  const bodies = new Set<string>();
  for (const part of board.parts) for (const b of bodyPositions(part)) bodies.add(key(b));
  return wireGridPoints({ from, to }).some((p) => bodies.has(key(p)));
}

interface PointInfo {
  /** 次数 = その点を端点とする配線の数 + その点を途中で通る配線の数 × 2 + 端子の数 + マーカーの数。 */
  degree: number;
  /** 端点・端子・マーカーの数(途中を通る配線は数えない)。0 なら、そこは配線が通り過ぎるだけで何ともつながらない。 */
  attached: number;
}

/** 各格子点の次数など。キーは `x,y`。何もない点は入らない。 */
export function pointInfo(board: BoardState, markers: readonly Marker[]): Map<string, PointInfo> {
  const info = new Map<string, PointInfo>();
  const add = (p: GridPoint, attached: number, through: number): void => {
    const k = key(p);
    const e = info.get(k) ?? { degree: 0, attached: 0 };
    e.degree += attached + through * 2;
    e.attached += attached;
    info.set(k, e);
  };
  for (const part of board.parts) for (const t of terminalPositions(part)) add(t, 1, 0);
  for (const m of markers) add(m, 1, 0);
  for (const w of board.wires) {
    const same = w.from.x === w.to.x && w.from.y === w.to.y;
    add(w.from, 1, 0);
    if (!same) add(w.to, 1, 0);
    for (const p of wireInteriorPoints(w)) add(p, 0, 1);
  }
  return info;
}

/**
 * 接続の●を描く点: 次数が 3 以上で何かが接続している点と、端子どうしが重なっている点。
 * 配線が途中どうしで交わるだけの点(次数 4)は、何ともつながらないので●にしない。
 * GND レールの点(`rail` のマーカー)も●にしない。
 */
export function junctionPoints(board: BoardState, markers: readonly Marker[]): GridPoint[] {
  const out = new Map<string, GridPoint>();
  for (const [k, e] of pointInfo(board, markers)) {
    if (e.degree >= 3 && e.attached >= 1) {
      const [x, y] = k.split(',').map(Number);
      out.set(k, { x, y });
    }
  }
  for (const p of terminalJunctions(board)) out.set(key(p), p);
  // GND レールはそれ自体が導体の線なので、レールの点には●を描かない
  for (const m of markers) if (m.rail) out.delete(key(m));
  return [...out.values()];
}

/** どこにもつながっていない配線の端点(次数 1)。重複なし。 */
export function floatingEnds(board: BoardState, markers: readonly Marker[]): GridPoint[] {
  const info = pointInfo(board, markers);
  const out = new Map<string, GridPoint>();
  for (const w of board.wires) {
    for (const p of [w.from, w.to]) {
      if (info.get(key(p))?.degree === 1) out.set(key(p), { x: p.x, y: p.y });
    }
  }
  return [...out.values()];
}

/**
 * どこにもつながっていない部品の端子(固定部品も含む)。
 * 次数が 1 = その点に、その端子のほかに端子・配線(端点も途中も)・マーカーが何もない。
 * ラッチの出力(T382)は、Q・Q̄ の片方だけを使えばよい(もう片方は数えない。両方とも空いていれば両方を数える)。
 */
export function openTerminals(board: BoardState, markers: readonly Marker[]): { partId: string; point: GridPoint }[] {
  const info = pointInfo(board, markers);
  const out: { partId: string; point: GridPoint }[] = [];
  for (const part of board.parts) {
    const terms = terminalPositions(part);
    const isOpen = (p: GridPoint): boolean => info.get(key(p))?.degree === 1;
    const outputs = isLatchType(part.type) ? terms.filter((t) => t.name === 'q' || t.name === 'qb') : [];
    const outputUsed = outputs.some((t) => !isOpen(t));
    for (const t of terms) {
      if (outputUsed && outputs.includes(t)) continue;
      if (isOpen(t)) out.push({ partId: part.id, point: { x: t.x, y: t.y } });
    }
  }
  return out;
}
