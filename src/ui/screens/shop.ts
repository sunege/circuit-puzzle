import { h } from '../dom';
import { gotoStageSelect } from '../state';
import type { MountScreen } from '../state';

// 中身は T16 で作る
export const mountShop: MountScreen = (root, store) => {
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '一覧へ戻る' }, '←');
  back.addEventListener('click', () => gotoStageSelect(store));

  const screen = h(
    'div',
    { class: 'screen shop' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, 'ショップ(準備中)')),
    h('p', { class: 'placeholder' }, 'ショップ(準備中)'),
  );
  root.append(screen);
  return () => screen.remove();
};
