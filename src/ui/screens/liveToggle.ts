import { h } from '../dom';

export interface LiveToggle {
  /** グラフ本体の左上に置くボタン。 */
  el: HTMLButtonElement;
  /** 札の見た目の幅(px)。凡例の左端をずらすのに使う。 */
  faceWidth(): number;
  get(): boolean;
}

/** 面を移っても保つ(同じアプリの中だけ。T67)。 */
let liveOn = true;

/**
 * 「試し」のトグル(T67)。いまの回路の線を点線で薄く出すかどうか。既定はオン。
 * 押すたびに onChange を呼ぶ。クリックはグラフ本体(演出を飛ばす)に伝えない。
 */
export function createLiveToggle(onChange: () => void): LiveToggle {
  const face = h('span', { class: 'graph-live-face' }, '試し');
  const el = h('button', { class: 'graph-live', type: 'button', 'aria-pressed': String(liveOn), title: 'いまの回路の線を点線で出す' }, face);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    liveOn = !liveOn;
    el.setAttribute('aria-pressed', String(liveOn));
    onChange();
  });
  return { el, faceWidth: () => face.offsetWidth, get: () => liveOn };
}
