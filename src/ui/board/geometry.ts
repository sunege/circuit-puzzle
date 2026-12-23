import { isLatchType } from '../../board/latches';
import { terminalPositions } from '../../board/model';
import type { BoardState, GridPoint, Marker, PlacedPart } from '../../board/model';
import { LOCK_H, LOCK_W, boardRect, labelSize, layoutAnnotations, markerTagRect, railSymbolAt } from './labels';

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

/** 接地記号の「GND」の文字まで含めた、記号の左右の広がり(px。記号の縦線の x から)。 */
const RAIL_SYMBOL_LEFT = 14;
const RAIL_SYMBOL_RIGHT = 14;
/** 回路の左端がこの x(格子点)以下なら、GND レール左端の接地記号も範囲に入れる。 */
const RAIL_SYMBOL_NEAR_X = 3;

/** 回路の範囲に入れる、値の文字・鍵・マーカーのタグ・接地記号(ワールド座標の長方形)。 */
function extraRects(board: BoardState, markers: readonly Marker[], cols: number, rows: number, withRailSymbol: boolean): Rect[] {
  const out: Rect[] = [];
  const add = (x0: number, y0: number, x1: number, y1: number): void => {
    out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  };
  for (const ann of layoutAnnotations(board, [...markers], boardRect(cols, rows)).values()) {
    if (ann.label) {
      const { w, h } = labelSize(ann.label.text);
      const x0 = ann.label.anchor === 'start' ? ann.label.x : ann.label.anchor === 'end' ? ann.label.x - w : ann.label.x - w / 2;
      add(x0, ann.label.y - h / 2, x0 + w, ann.label.y + h / 2);
    }
    if (ann.lock) add(ann.lock.x - LOCK_W / 2, ann.lock.y - LOCK_H / 2, ann.lock.x + LOCK_W / 2, ann.lock.y + LOCK_H / 2);
  }
  for (const m of markers) {
    if (m.rail) continue;
    const t = markerTagRect(m, markers);
    add(t.x0, t.y0, t.x1, t.y1);
  }
  const sym = railSymbolAt(markers.filter((m) => m.rail));
  if (sym && withRailSymbol) add(sym.x - RAIL_SYMBOL_LEFT, sym.y - 18, sym.x + RAIL_SYMBOL_RIGHT, sym.y + 20);
  return out;
}

/**
 * 回路の範囲(ワールド座標)。マーカー・部品の端子・配線の端点を囲む長方形に FIT_PAD_CELLS の余白を足す。
 * GND レールのマーカー(rail)は y だけを含める。
 * 値の文字・鍵・マーカーのタグ(T58)と、回路の左端が x ≤ 3 のとき、または何も置いていないときの GND の接地記号も含める。
 * 最小 FIT_MIN_CELLS × FIT_MIN_CELLS マス(中心は回路の中心)で、盤面(boardBounds)の内側に収める。
 * 何もなければ盤面全体。pad(余白)と minCells(最小の大きさ)はマス。単元の図(T147)は小さめにして図を大きく見せる。
 */
export function contentBounds(
  board: BoardState,
  markers: readonly Marker[],
  cols: number,
  rows: number,
  pad = FIT_PAD_CELLS,
  minCells = FIT_MIN_CELLS,
): Rect {
  const whole = boardBounds(cols, rows);
  // GND レールの点(rail)は y だけを含める(レールの行まで見えるように下へ広げるが、横は回路の範囲のまま)
  const pts: GridPoint[] = markers.filter((m) => !m.rail);
  for (const part of board.parts) pts.push(...terminalPositions(part));
  for (const w of board.wires) pts.push(w.from, w.to);
  const railYs = markers.filter((m) => m.rail).map((m) => m.y);
  if (pts.length === 0) return whole;

  // 回路の左端が近いとき、または何も置いていないとき(固定部品とマーカーだけ)は、GND の記号まで見せる
  const empty = board.wires.length === 0 && board.parts.every((p) => p.fixed);
  const extras = extraRects(board, markers, cols, rows, empty || Math.min(...pts.map((p) => p.x)) <= RAIL_SYMBOL_NEAR_X);
  // 格子点はマス、文字などの長方形は px で持つので、すべて px にそろえる
  const xs = [...pts.map((p) => p.x * CELL), ...extras.flatMap((r) => [r.x, r.x + r.w])];
  const ys = [...pts.map((p) => p.y * CELL), ...railYs.map((y) => y * CELL), ...extras.flatMap((r) => [r.y, r.y + r.h])];
  const span = (vals: number[], min: number, max: number): [number, number] => {
    let lo = Math.min(...vals) - pad * CELL;
    let hi = Math.max(...vals) + pad * CELL;
    const least = minCells * CELL;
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

/** 基準点から右上・右下の 2 端子へ分かれる形の部品(切替スイッチ・トランジスタ NPN / PNP・FET)。 */
export function isForkShaped(type: PlacedPart['type']): boolean {
  return type === 'spdt' || type === 'npn' || type === 'pnp' || type === 'nmos' || type === 'pmos';
}

/** オペアンプと同じ形(入力 2 つが左の上下、出力が右の (3,0))の部品(オペアンプ・論理ゲート・乗算器・遅延・鍵盤。T116・T231・T283)。 */
export function isTriangleShaped(type: PlacedPart['type']): boolean {
  return type === 'opamp' || type === 'multiplier' || type === 'delay' || type === 'keyboard' || type === 'tracer' || type === 'pen' || type.startsWith('gate');
}

/** 4 端子 (0,±1)・(3,±1) の部品(トランス T189・ラッチ T382)。オペアンプと同じ大きさの枠・アイコン。 */
export function isFourCorner(type: PlacedPart['type']): boolean {
  return type === 'transformer' || isLatchType(type);
}

/** オペアンプと同じ大きさの枠(幅 3 マス・高さ 2 マス)の部品(オペアンプ・論理ゲート・トランス・ラッチ)。 */
export function isWideShaped(type: PlacedPart['type']): boolean {
  return isTriangleShaped(type) || isFourCorner(type);
}

/**
 * 部品の選択の枠(回す前の、部品の原点からのワールド座標)。本体と端子を囲む。
 * overlay の選択の枠と、ツールバーの位置決め(toolbarPlace)で使う。
 */
export function selectionFrame(type: PlacedPart['type']): Rect {
  if (isForkShaped(type)) return { x: -12, y: -52, w: 104, h: 104 };
  if (isLatchType(type)) return { x: -12, y: -62, w: 144, h: 124 }; // 箱が ±56 まである(T382)
  if (isWideShaped(type)) return { x: -12, y: -52, w: 144, h: 104 }; // − (0,-40)・+ (0,40)・out (120,0)。トランスは (0,±40)・(120,±40)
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
