import { allStages } from '../../stages';
import { h } from '../dom';
import { gotoShop, gotoStage } from '../state';
import type { MountScreen } from '../state';

export const mountStageSelect: MountScreen = (root, store) => {
  // フェーズ 2 の間は全面を遊べる状態で表示する(ロックは T16)
  const items = allStages().map((stage) => {
    const button = h(
      'button',
      { class: 'stage-item', type: 'button' },
      h('span', { class: 'stage-no' }, String(stage.id)),
      h('span', { class: 'stage-title' }, stage.title),
    );
    button.addEventListener('click', () => gotoStage(store, stage.id));
    return h('li', {}, button);
  });

  const shop = h('button', { class: 'btn', type: 'button' }, 'ショップ');
  shop.addEventListener('click', () => gotoShop(store));

  const screen = h(
    'div',
    { class: 'screen stage-select' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), shop),
    h('ul', { class: 'stage-list' }, ...items),
  );
  root.append(screen);
  return () => screen.remove();
};
