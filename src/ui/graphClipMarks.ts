// 縦軸を切ったときの札(「↑ 1.2 kV」)。graph.ts から分けた(T49・T155)。
import { clipLabel } from './graphAxis';
import { s } from './board/svg';

export interface ClipMark {
  /** 切った側の出力の最大(上)・最小(下)(表示の単位。切っていなければ null)。 */
  clip: { over: number | null; under: number | null };
  /** 表示の単位への倍率。 */
  scale: number;
  unitKey: 'V' | 'mA';
  /** 札を内側へずらす量(右の軸は左の軸の 1 行内側)。 */
  dy: number;
}

export function appendClipMarks(svg: SVGSVGElement, marks: readonly ClipMark[], box: { x1: number; y0: number; y1: number }): void {
  for (const { clip: c, scale, unitKey, dy } of marks) {
    for (const [v, y, mark] of [
      [c.over, box.y1 + 10 + dy, '↑'],
      [c.under, box.y0 - 8 - dy, '↓'],
    ] as const) {
      if (v === null) continue;
      svg.append(s('text', { class: 'g-clip', x: box.x1 - 4, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, `${mark} ${clipLabel(v / scale, unitKey)}`));
    }
  }
}
