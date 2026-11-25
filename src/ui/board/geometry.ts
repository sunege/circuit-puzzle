import { terminalPositions } from '../../board/model';
import type { BoardState, GridPoint, Marker, PlacedPart } from '../../board/model';

/** 1 マスの大きさ(拡大率 1 のときの px)。盤面の描画はこの単位の「ワールド座標」で行う。 */
export const CELL = 40;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 盤面全体を囲む長方形(ワールド座標)。端の格子点のまわりに 0.75 マスの余白を付ける。 */
export function boardBounds(cols: number, rows: number): Rect {
  const pad = CELL * 0.75;
  return { x: -pad, y: -pad, w: (cols - 1) * CELL + pad * 2, h: (rows - 1) * CELL + pad * 2 };
}

/** 回転(時計回り、y は下向き)を適用する。model.ts の rotateOffset と同じ向き。 */
export function rotatePx(x: number, y: number, rot: number): [number, number] {
  let px = x;
  let py = y;
  for (let i = 0; i < rot / 90; i++) [px, py] = [-py, px];
  return [px, py];
}

/** 「回路に合わせる」の余白(マス)。 */
export const FIT_PAD_CELLS = 1.5;
/** 「回路に合わせる」の範囲の最小の大きさ(マス)。 */
export const FIT_MIN_CELLS = 7;

/** [lo, hi] を、大きさを保ったまま [min, max] の内側へ寄せる(大きければ min〜max に縮める)。 */
function fitInside(lo: number, hi: number, min: number, max: number): [number, number] {
  const size = Math.min(hi - lo, max - min);
  const start = Math.min(max - size, Math.max(min, lo));
  return [start, start + size];
}

/**
 * 回路の範囲(ワールド座標)。マーカー・部品の端子・配線の端点を囲む長方形に FIT_PAD_CELLS の余白を足す。
 * GND レールのマーカー(rail)は y だけを含める。
 * 最小 FIT_MIN_CELLS × FIT_MIN_CELLS マス(中心は回路の中心)で、盤面(boardBounds)の内側に収める。
 * 何もなければ盤面全体。
 */
export function contentBounds(board: BoardState, markers: readonly Marker[], cols: number, rows: number): Rect {
  const whole = boardBounds(cols, rows);
  // GND レールの点(rail)は y だけを含める(レールの行まで見えるように下へ広げるが、横は回路の範囲のまま)
  const pts: GridPoint[] = markers.filter((m) => !m.rail);
  for (const part of board.parts) pts.push(...terminalPositions(part));
  for (const w of board.wires) pts.push(w.from, w.to);
  const railYs = markers.filter((m) => m.rail).map((m) => m.y);
  if (pts.length === 0) return whole;

  const xs = pts.map((p) => p.x);
  const ys = [...pts.map((p) => p.y), ...railYs];
  const span = (vals: number[], min: number, max: number): [number, number] => {
    let lo = (Math.min(...vals) - FIT_PAD_CELLS) * CELL;
    let hi = (Math.max(...vals) + FIT_PAD_CELLS) * CELL;
    const least = FIT_MIN_CELLS * CELL;
    if (hi - lo < least) {
      const mid = (lo + hi) / 2;
      lo = mid - least / 2;
      hi = mid + least / 2;
    }
    return fitInside(lo, hi, min, max);
  };
  const [x0, x1] = span(xs, whole.x, whole.x + whole.w);
  const [y0, y1] = span(ys, whole.y, whole.y + whole.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * 部品の選択の枠(回す前の、部品の原点からのワールド座標)。本体と端子を囲む。
 * overlay の選択の枠と、ツールバーの位置決め(toolbarPlace)で使う。
 */
export function selectionFrame(type: PlacedPart['type']): Rect {
  if (type === 'spdt' || type === 'npn') return { x: -12, y: -52, w: 104, h: 104 };
  if (type === 'opamp') return { x: -12, y: -52, w: 144, h: 104 }; // − (0,-40)・+ (0,40)・out (120,0)
  if (type === 'pot') return { x: -12, y: -52, w: 104, h: 78 }; // 中点 w (40, -40) まで
  return { x: -12, y: -26, w: 104, h: 52 };
}

/** 部品の選択の枠を回して、ワールド座標の軸にそろった長方形にしたもの。 */
export function partBox(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>): Rect {
  const f = selectionFrame(part.type);
  const corners = [
    [f.x, f.y],
    [f.x + f.w, f.y],
    [f.x, f.y + f.h],
    [f.x + f.w, f.y + f.h],
  ].map(([cx, cy]) => rotatePx(cx, cy, part.rot));
  const xs = corners.map((c) => c[0] + part.x * CELL);
  const ys = corners.map((c) => c[1] + part.y * CELL);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
