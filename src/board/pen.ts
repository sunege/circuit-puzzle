// お絵かきペン(T297)の部品の設定。純粋。シミュレータの素子は `sim/pen.ts`(T296)。
import type { BoardState } from './model';

/** 絵(格子点の列。x・y は −5〜5 の整数、1 マス = 1 V。最後の点から最初の点へ閉じる)と、観測時間の間の周の数 */
export interface PenParams {
  points: [number, number][];
  loops: 1 | 2 | 4 | 8;
}

export const PEN_MAX_POINTS = 40;
export const PEN_GRID = 5;
export const PEN_LOOPS: readonly PenParams['loops'][] = [1, 2, 4, 8];

/** 見本の絵(仕様の表の順。T298 のシートと T300 の回路例が使う) */
export const PEN_PRESETS: readonly { name: string; points: [number, number][] }[] = [
  { name: '星', points: [[0, 5], [3, -4], [-5, 2], [5, 2], [-3, -4]] },
  { name: '家', points: [[-3, -4], [3, 2], [-3, 2], [0, 5], [3, 2], [3, -4], [-3, 2], [-3, -4], [3, -4]] },
  { name: 'ハート', points: [[0, -4], [-4, 0], [-5, 2], [-4, 4], [-2, 4], [0, 2], [2, 4], [4, 4], [5, 2], [4, 0]] },
  { name: '円', points: [[5, 0], [4, 3], [3, 4], [0, 5], [-3, 4], [-4, 3], [-5, 0], [-4, -3], [-3, -4], [0, -5], [3, -4], [4, -3]] },
  { name: '四角', points: [[-4, -4], [4, -4], [4, 4], [-4, 4]] },
  { name: '旗', points: [[-3, -5], [-3, 5], [4, 3], [-3, 1]] },
  { name: '魚', points: [[-5, 0], [-1, 3], [3, 1], [5, 3], [5, -3], [3, -1], [-1, -3]] },
  { name: '矢印', points: [[-5, -1], [1, -1], [1, -4], [5, 0], [1, 4], [1, 1], [-5, 1]] },
];

/** 置いたときの既定(星・4 周) */
export const DEFAULT_PEN_PARAMS: PenParams = { points: PEN_PRESETS[0].points.map(([x, y]): [number, number] => [x, y]), loops: 4 };

export const samePen = (a: PenParams | undefined, b: PenParams): boolean =>
  a !== undefined && a.loops === b.loops && a.points.length === b.points.length && a.points.every((p, k) => p[0] === b.points[k][0] && p[1] === b.points[k][1]);

const isGridCoord = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= -PEN_GRID && n <= PEN_GRID;

/** 読み込んだ値を設定にする。形が不正な欄は既定に直す(読めない値でファイル全体を捨てない)。41 点目以降は捨てる */
export function readPenParams(v: unknown): PenParams {
  const o = typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const loops = o.loops === 1 || o.loops === 2 || o.loops === 4 || o.loops === 8 ? o.loops : DEFAULT_PEN_PARAMS.loops;
  let points = DEFAULT_PEN_PARAMS.points.map(([x, y]): [number, number] => [x, y]);
  if (Array.isArray(o.points)) {
    const cut: unknown[] = o.points.slice(0, PEN_MAX_POINTS);
    const ok = cut.every((p) => Array.isArray(p) && p.length === 2 && isGridCoord(p[0]) && isGridCoord(p[1]));
    if (ok) points = (cut as [number, number][]).map(([x, y]): [number, number] => [x, y]);
  }
  return { points, loops };
}

/** ペンの設定(絵・周)を変える。ペンでない・固定部品・同じ値なら元の盤面。 */
export function setPartPen(board: BoardState, id: string, pen: PenParams): BoardState {
  const part = board.parts.find((p) => p.id === id);
  if (!part || part.fixed || part.type !== 'pen' || samePen(part.pen, pen)) return board;
  return { ...board, parts: board.parts.map((p) => (p === part ? { ...part, pen: { points: pen.points.map(([x, y]): [number, number] => [x, y]), loops: pen.loops } } : p)) };
}
