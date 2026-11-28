import { h } from '../dom';

export interface XyToggle {
  /** グラフ本体の右上に置くボタン(測定点が 2 つ未満の間は隠す)。 */
  el: HTMLButtonElement;
  /** XY 表示にするか(測定点が 2 つ未満なら常に false)。 */
  get(): boolean;
  /** 今の測定点の数を知らせる(2 つ未満ならボタンを隠す)。 */
  setCount(n: number): void;
}

/**
 * 実験室の「XY」のトグル(T98)。状態は作った画面が持つ(実験室を出たら忘れる)。
 * 押すたびに onChange を呼ぶ。クリックはグラフ本体(演出を飛ばす)に伝えない。
 */
export function createXyToggle(onChange: () => void): XyToggle {
  let on = false;
  let count = 0;
  const el = h('button', { class: 'graph-zoom graph-xy', type: 'button', 'aria-pressed': 'false', title: '横と縦に測定点を 1 つずつとって描く', hidden: '' }, h('span', { class: 'graph-zoom-face' }, 'XY'));
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    on = !on;
    el.setAttribute('aria-pressed', String(on));
    onChange();
  });
  return {
    el,
    get: () => on && count >= 2,
    setCount(n) {
      count = n;
      el.hidden = n < 2;
    },
  };
}
