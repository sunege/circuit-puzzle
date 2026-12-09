import { wireGridPoints } from './layout';
import { normalizeWires } from './fixed';
import { bodyPositions, terminalPositions } from './shape';
import type { BoardState, GridPoint, PlacedPart, Wire } from './model';

// 配線の上にまっすぐな 2 端子の部品を置くとき、配線を切って間に入れる(T277)。純粋な計算。

type PartShape = Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>;

const key = (p: GridPoint): string => `${p.x},${p.y}`;

/**
 * 端子が 2 つで、本体の点がその間の直線上にある部品なら、端子 A・B と間の格子点(両端を除く)を返す。そうでなければ null。
 * 端子の間の格子点が本体の点と一致しなければ(途中に本体のない 2 端子など)対象にしない。
 */
function straightTwoTerminal(part: PartShape): { a: GridPoint; b: GridPoint; inner: GridPoint[] } | null {
  const t = terminalPositions(part);
  if (t.length !== 2) return null;
  const a = { x: t[0].x, y: t[0].y };
  const b = { x: t[1].x, y: t[1].y };
  if (a.x !== b.x && a.y !== b.y) return null; // 縦か横だけ
  if (a.x === b.x && a.y === b.y) return null;
  const inner = wireGridPoints({ from: a, to: b }).slice(1, -1);
  const body = bodyPositions(part);
  if (body.length !== inner.length) return null;
  const innerKeys = new Set(inner.map(key));
  return body.every((p) => innerKeys.has(key(p))) ? { a, b, inner } : null;
}

/**
 * part を置くために配線を切った盤(part はまだ足さない)。入れられなければ null。
 * 入れられる条件(すべて):
 * - 部品が、端子 2 つで本体が端子の間の直線上にあるまっすぐな部品(縦か横)。
 * - 端子 A から B までの区間が、プレイヤーの配線で隙間なく覆われている(1 本でも、同じ直線上でつながった何本かでもよい)。
 * - 覆っている配線に固定の配線(`Wire.fixed`)がない。
 * - A と B の間(両端を除く)の点に、ほかの部品(`ignoreId` を除く)の端子・本体、`blocked`(測定点)、
 *   覆っている配線以外の配線の端点・途中の点がない。覆っている配線どうしのつなぎ目はよい。
 * 入れたあとは、覆っていた配線を A・B で切って間を取り除く(外側の部分は端点を A・B にして残し、長さ 0 は消す)。
 */
export function insertOnWire(
  board: BoardState,
  part: PartShape,
  ignoreId?: string,
  blocked: readonly GridPoint[] = [],
): BoardState | null {
  const shape = straightTwoTerminal(part);
  if (!shape) return null;
  const { a, b, inner } = shape;
  const line = wireGridPoints({ from: a, to: b }); // A, …, B
  const innerKeys = new Set(inner.map(key));

  // 区間を 1 マスずつ見て、そのマスをまるごと含む配線(両端の点を持つ配線)で覆われているか
  const covering = new Set<Wire>();
  for (let i = 0; i + 1 < line.length; i++) {
    const p = key(line[i]);
    const q = key(line[i + 1]);
    const hit = board.wires.filter((w) => {
      const keys = wireGridPoints(w).map(key);
      return keys.includes(p) && keys.includes(q);
    });
    if (hit.length === 0) return null;
    for (const w of hit) covering.add(w);
  }
  if ([...covering].some((w) => w.fixed)) return null;

  // 間の点を塞ぐもの
  for (const other of board.parts) {
    if (other.id === ignoreId) continue;
    if (terminalPositions(other).some((p) => innerKeys.has(key(p)))) return null;
    if (bodyPositions(other).some((p) => innerKeys.has(key(p)))) return null;
  }
  if (blocked.some((p) => innerKeys.has(key(p)))) return null;
  for (const w of board.wires) {
    if (covering.has(w)) {
      // 覆っている配線は、端点が間の点にあってよい(つなぎ目)。ただし直線でなければならない
      if (w.from.x !== w.to.x && w.from.y !== w.to.y) return null;
      continue;
    }
    if (wireGridPoints(w).some((p) => innerKeys.has(key(p)))) return null; // 端点も途中の点も
  }

  // 切る。A・B の外側の部分だけ残す
  const horizontal = a.y === b.y;
  const coord = (p: GridPoint): number => (horizontal ? p.x : p.y);
  const lo = Math.min(coord(a), coord(b));
  const hi = Math.max(coord(a), coord(b));
  const at = (c: number, other: GridPoint): GridPoint => (horizontal ? { x: c, y: other.y } : { x: other.x, y: c });
  const wires: Wire[] = [];
  const usedIds = new Set(board.wires.map((w) => w.id));
  const freshId = (): string => {
    let n = 1;
    while (usedIds.has(`w${n}`)) n++;
    const id = `w${n}`;
    usedIds.add(id);
    return id;
  };
  for (const w of board.wires) {
    if (!covering.has(w)) {
      wires.push(w);
      continue;
    }
    const c1 = coord(w.from);
    const c2 = coord(w.to);
    const wLo = Math.min(c1, c2);
    const wHi = Math.max(c1, c2);
    const reversed = c1 > c2;
    // 外側の部分(小さい側: wLo〜lo、大きい側: hi〜wHi)。向きは元の配線に合わせる
    const pieces: [number, number][] = [];
    if (wLo < lo) pieces.push([wLo, lo]);
    if (wHi > hi) pieces.push([hi, wHi]);
    pieces.forEach(([from, to], i) => {
      const f = at(reversed ? to : from, w.from);
      const t = at(reversed ? from : to, w.from);
      wires.push({ id: i === 0 ? w.id : freshId(), from: f, to: t });
    });
  }
  return normalizeWires({ ...board, wires });
}
