import { displayNo } from '../../stages/worlds';
import { getStage } from '../../stages';
import { createCoinChip } from '../coins';
import { h } from '../dom';
import { leaveShop } from '../state';
import type { MountScreen } from '../state';
import { createGoodsShelf } from './shopGoods';

// ショップは「道具・飾り」の棚だけ(部品は在庫と手持ちで、買わない)。

export const mountShop: MountScreen = (root, store) => {
  const fromId = store.getState().shopFrom;
  const stage = fromId === null ? null : getStage(fromId);
  const backLabel = !stage ? '戻る' : stage.lab ? '実験室に戻る' : stage.custom ? '問題に戻る' : `ステージ ${displayNo(stage.id)} に戻る`;
  const back = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': backLabel }, '←');
  back.addEventListener('click', () => leaveShop(store));
  const coins = createCoinChip(store.getState().save.coins);
  const shelf = createGoodsShelf(store);

  const screen = h(
    'div',
    { class: 'screen shop' },
    h('header', { class: 'header' }, back, h('h1', { class: 'header-title' }, 'ショップ'), coins.el),
    h(
      'div',
      { class: 'shop-body' },
      h('p', { class: 'shop-intro' }, 'キット・見た目・道具・飾りを買えます。買った値段で売り戻せます。素子は買わずに、クリアしたステージから在庫に入ります。'),
      h('section', { class: 'shop-panel' }, shelf.el),
      h('p', { class: 'shop-foot' }, '素子の出し入れは、ステージのトレイの「＋ 在庫」で行います。'),
    ),
  );
  root.append(screen);
  shelf.render();

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    shelf.render();
  });
  return () => {
    unsubscribe();
    screen.remove();
  };
};
