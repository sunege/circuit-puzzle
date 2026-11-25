import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import { canZoomJudge } from '../graphRange';
import type { GraphZoom } from '../graphRange';

export interface ZoomToggle {
  /** グラフ本体の右上に置くボタン。拡大できない面では null。 */
  el: HTMLButtonElement | null;
  get(): GraphZoom;
}

/**
 * 「判定区間を拡大」のトグル(T35。ripple の面だけ)。状態は作った画面が持つ(面を出たら全体に戻る)。
 * 押すたびに onChange を呼ぶ。クリックはグラフ本体(演出を飛ばす)に伝えない。
 */
export function createZoomToggle(stage: StageDef, onChange: () => void): ZoomToggle {
  let zoom: GraphZoom = 'full';
  if (!canZoomJudge(stage)) return { el: null, get: () => zoom };
  const el = h('button', { class: 'graph-zoom', type: 'button', 'aria-pressed': 'false' }, h('span', { class: 'graph-zoom-face' }, '判定区間を拡大'));
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    zoom = zoom === 'full' ? 'judge' : 'full';
    el.setAttribute('aria-pressed', String(zoom === 'judge'));
    onChange();
  });
  return { el, get: () => zoom };
}
