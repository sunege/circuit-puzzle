import { followTerminals, normalizeWires } from './fixed';
import type { BoardState, GridPoint, Marker } from './model';
import { bodyPositions } from './shape';

// 動かした OUT(BoardState.markerMoves)まわりの純粋な計算(T87)。

/** OUT を動かすときに見る面の情報(`constraintsOf` / `markerCheck` が作る)。 */
export interface MarkerRules {
  cols: number;
  rows: number;
  /** GND レールの行。 */
  groundY: number;
  /** 面の定義のマーカー(GND レールを含まない)。 */
  home: readonly Marker[];
  /** 動かせるラベル(`movableMarkerLabels`)。 */
  movable: ReadonlySet<string>;
}

export const MARKER_NOT_MOVABLE = 'この測定点は動かせません';
export const MARKER_OUTSIDE = '盤面の外には置けません';
export const MARKER_ON_RAIL = 'GND レールの上には置けません';
export const MARKER_ON_BODY = '部品の本体の上には置けません';
export const MARKER_ON_MARKER = 'ほかの測定点と重なります';

const samePoint = (a: GridPoint, b: GridPoint): boolean => a.x === b.x && a.y === b.y;

/** マーカーの一覧に markerMoves を当てる(レールと動かしていないものはそのまま)。moves がなければ同じ配列。 */
export function applyMarkerMoves(markers: readonly Marker[], moves?: Readonly<Record<string, GridPoint>>): readonly Marker[] {
  if (!moves) return markers;
  return markers.map((m) => {
    const to = m.rail ? undefined : moves[m.label];
    return to ? { ...m, x: to.x, y: to.y } : m;
  });
}

/**
 * OUT を `to` へ動かす。今の点に端点があったプレイヤーの配線も一緒に動かす(固定の配線は動かさない)。
 * `home` は面の定義の位置で、そこへ戻したら markerMoves のキーを消す(空になれば項目ごと)。同じ点なら同じ盤面。
 */
export function moveMarker(board: BoardState, label: string, to: GridPoint, home: GridPoint): BoardState {
  const from = board.markerMoves?.[label] ?? home;
  if (samePoint(from, to)) return board;
  const moves: Record<string, GridPoint> = { ...board.markerMoves };
  if (samePoint(to, home)) delete moves[label];
  else moves[label] = { x: to.x, y: to.y };
  const next: BoardState = { ...board, wires: followTerminals(board.wires, [from], [to]) };
  if (Object.keys(moves).length > 0) next.markerMoves = moves;
  else delete next.markerMoves;
  return normalizeWires(next);
}

/** OUT を `to` に置けない理由(日本語)。置けるなら null。board は固定部品込み。 */
export function markerMoveProblem(board: BoardState, label: string, to: GridPoint, rules: MarkerRules): string | null {
  if (!rules.movable.has(label) || !rules.home.some((m) => m.label === label && !m.rail)) return MARKER_NOT_MOVABLE;
  if (!Number.isInteger(to.x) || !Number.isInteger(to.y)) return MARKER_OUTSIDE;
  if (to.x < 0 || to.x >= rules.cols || to.y < 0 || to.y >= rules.rows) return MARKER_OUTSIDE;
  if (to.y === rules.groundY) return MARKER_ON_RAIL;
  if (board.parts.some((p) => bodyPositions(p).some((b) => samePoint(b, to)))) return MARKER_ON_BODY;
  const others = applyMarkerMoves(rules.home, board.markerMoves).filter((m) => m.label !== label && !m.rail);
  if (others.some((m) => samePoint(m, to))) return MARKER_ON_MARKER;
  return null;
}

/** markerMoves の問題(validateBoard 用)。rules がなければ、動かした OUT はすべて問題。 */
export function markerMovesIssues(board: BoardState, rules: MarkerRules | undefined): string[] {
  const issues: string[] = [];
  for (const [label, to] of Object.entries(board.markerMoves ?? {})) {
    const problem = rules ? markerMoveProblem(board, label, to, rules) : MARKER_NOT_MOVABLE;
    if (problem) issues.push(`測定点 ${label} の位置: ${problem}`);
  }
  return issues;
}
