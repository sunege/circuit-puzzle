import { h } from '../dom';
import { PLOT_LEFT } from '../graph';

export interface LiveToggle {
  /** グラフ本体の上の行、枠の左端に置くボタン。 */
  el: HTMLButtonElement;
  /** 凡例の左端(px)。札の右から始める。札が出ていなければ 0。 */
  legendInset(): number;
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
  // 縦軸の目盛りの数値・単位に重ならないよう、札の左端を枠の左端にそろえる(ボタンの左の余白 4 px を引く)
  el.style.left = `${PLOT_LEFT - 4}px`;
  const legendInset = (): number => (face.offsetWidth > 0 ? PLOT_LEFT + face.offsetWidth + 8 : 0);
  return { el, legendInset, get: () => liveOn };
}
