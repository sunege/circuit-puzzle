import type { GridPoint } from '../../board/model';
import { CELL } from './geometry';
import { s } from './svg';

/** 接続の●(塗りつぶしの円)。端子どうしが同じ点にあるときと、配線の分岐(T22)で使う。 */
export function junctionDot(p: GridPoint): SVGElement {
  return s('circle', { cx: p.x * CELL, cy: p.y * CELL, r: 6, class: 'junction' });
}
