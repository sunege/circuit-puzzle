import type { StageDef } from '../../stages/types';
import { clearGhostHint, renderGhostHint } from '../board/ghostHint';
import { h } from '../dom';

export interface Ghost {
  /** 盤の右上の「置き場所を隠す ✕」。出している間だけ見える。 */
  el: HTMLElement;
  /** 置き場所を出す。 */
  show(): void;
  hide(): void;
  /** 盤を描き直した直後に呼ぶ(出している間だけ層を足し直す)。 */
  redraw(): void;
}

/** 「置き場所」のヒント(T64)の出し入れ。状態はこの画面の中だけ(面を出たら消える)。 */
export function createGhost(stage: StageDef, svg: SVGSVGElement): Ghost {
  let on = false;
  const el = h('button', { class: 'btn ghost-hint-off', type: 'button', hidden: '' }, '置き場所を隠す ✕');
  const sync = (): void => {
    el.hidden = !on;
    if (on) renderGhostHint(svg, stage.reference);
    else clearGhostHint(svg);
  };
  el.addEventListener('click', () => {
    on = false;
    sync();
  });
  return {
    el,
    show() {
      on = true;
      sync();
    },
    hide() {
      on = false;
      sync();
    },
    redraw() {
      if (on) sync();
    },
  };
}
