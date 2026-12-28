// 種類に合わせてグラフを描く(measureController から分けた)。実験室のタイミング(T387)だけ、段の数に合わせて先に本体を広げる。
import type { GraphGeometry, GraphInput } from '../graph';
import { labTimingHeight } from '../graphLabTiming';
import { RENDERERS } from '../graphRenderers';

/** 実験室のグラフ本体の高さの下限と印 `.timing-body`・帯の中の高さ `--band-chart-h`(compact.css・compactPlay.ts が使う)。ほかの種類なら元に戻す。 */
function fitLabBody(body: HTMLElement, height: { body: number; band: number } | null): void {
  body.style.minHeight = height === null ? '' : `${height.body}px`;
  body.style.setProperty('--band-chart-h', height === null ? '' : `${height.band}px`);
  if (height === null && body.classList.contains('timing-body')) body.scrollTop = 0; // 帯の中でスクロールしたまま波形にしない
  body.classList.toggle('timing-body', height !== null);
}

export function drawGraphIn(body: HTMLElement, svg: SVGSVGElement, mode: keyof typeof RENDERERS, input: GraphInput): GraphGeometry {
  if (input.stage.lab) fitLabBody(body, mode === 'timing' ? labTimingHeight(input, svg.clientWidth || 360) : null);
  return RENDERERS[mode](svg, input);
}
