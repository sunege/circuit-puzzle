import { pointInfo } from '../../board/layout';
import type { BoardState, GridPoint, Marker, Wire } from '../../board/model';
import { CELL } from './geometry';
import { s } from './svg';

/** 切れ目の長さ(px)。交点を中心にして縦の線を隠す長さ。 */
const GAP = 12;
/** 横の線の太さの半分(.wire の stroke-width 4)。横の線の帯は隠さない。 */
const HALF_WIRE = 2;

const isH = (w: Wire): boolean => w.from.y === w.to.y && w.from.x !== w.to.x;
const isV = (w: Wire): boolean => w.from.x === w.to.x && w.from.y !== w.to.y;
const between = (v: number, a: number, b: number): boolean => v > Math.min(a, b) && v < Math.max(a, b);

/**
 * つながっていない配線の十字(横の配線の途中と縦の配線の途中が交わる点)。
 * 交点に配線の端点・部品の端子・印の点があるときは、つながっているので含めない。
 * `under` は縦の配線の id(切れ目を入れる側)。
 */
export function wireCrossings(board: Pick<BoardState, 'parts' | 'wires'>, markers: readonly Marker[]): { point: GridPoint; under: string }[] {
  const info = pointInfo(board as BoardState, markers);
  const out: { point: GridPoint; under: string }[] = [];
  for (const v of board.wires) {
    if (!isV(v)) continue;
    for (const h of board.wires) {
      if (!isH(h)) continue;
      const x = v.from.x;
      const y = h.from.y;
      if (!between(x, h.from.x, h.to.x) || !between(y, v.from.y, v.to.y)) continue;
      if ((info.get(`${x},${y}`)?.attached ?? 0) > 0) continue;
      if (out.some((c) => c.under === v.id && c.point.x === x && c.point.y === y)) continue;
      out.push({ point: { x, y }, under: v.id });
    }
  }
  return out;
}

/**
 * 十字の縦の線の切れ目(盤の背景の色の短い線 2 本)。横の線の帯は覆わず、横の線は切れない。
 * 配線・電位の色・電流の流れの層より上に置く。操作は下へ通す。`only` があれば、その点だけ描く。
 */
export function renderCrossings(board: Pick<BoardState, 'parts' | 'wires'>, markers: readonly Marker[], only: (p: GridPoint) => boolean = () => true): SVGElement[] {
  const list = wireCrossings(board, markers).filter((c) => only(c.point));
  if (list.length === 0) return [];
  const half = GAP / 2;
  const lines = list.flatMap(({ point }) => {
    const x = point.x * CELL;
    const y = point.y * CELL;
    return [
      s('line', { x1: x, y1: y - half, x2: x, y2: y - HALF_WIRE, class: 'wire-gap' }),
      s('line', { x1: x, y1: y + HALF_WIRE, x2: x, y2: y + half, class: 'wire-gap' }),
    ];
  });
  return [s('g', { class: 'wire-gaps', 'aria-hidden': 'true' }, ...lines)];
}

