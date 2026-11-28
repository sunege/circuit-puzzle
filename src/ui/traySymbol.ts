import type { PartType } from '../board/model';
import { isForkShaped, isTriangleShaped } from './board/geometry';
import { symbolShapes } from './board/symbols';
import { s } from './board/svg';

/** 部品の記号(トレイのボタン・ショップ・部品カードなどで使う小さな SVG)。 */
export function symbolIcon(type: PartType): SVGSVGElement {
  const tall = isForkShaped(type) || type === 'pot';
  // オペアンプ(と同じ形の論理ゲート)は out が (120, 0) まで、三角形が ±56 まであるので広く取る
  const viewBox = isTriangleShaped(type) ? '-8 -60 136 120' : tall ? '-8 -46 96 92' : '-8 -24 96 48';
  return s(
    'svg',
    { class: 'tray-symbol', viewBox, 'aria-hidden': 'true' },
    s('g', { class: 'part' }, ...symbolShapes(type)),
  );
}
