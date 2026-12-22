import { LAB_STAGE_ID } from '../../stages/lab';
import { navIcon } from '../deskIcons';
import type { NavIconName } from '../deskIcons';
import { h } from '../dom';
import { gotoLearn, gotoShop, gotoStage, gotoStageSelect } from '../state';
import type { AppStore } from '../state';

const ITEMS: readonly { id: NavIconName; label: string; action?: string; go(store: AppStore): void }[] = [
  { id: 'puzzle', label: 'パズル', go: (store) => gotoStageSelect(store) },
  { id: 'learn', label: '学ぶ', go: (store) => gotoLearn(store) },
  { id: 'lab', label: '実験室', action: 'open-lab', go: (store) => gotoStage(store, LAB_STAGE_ID) },
  { id: 'shop', label: 'ショップ', action: 'open-shop', go: (store) => gotoShop(store) },
];

/**
 * ホームの行き先の 4 つのボタン(T370)。ヘッダーの中と画面の下に 1 つずつ置き、画面の幅で片方だけを見せる(styles/home.css)。
 * `active` は今いる一覧。実験室とショップは別の画面なので、選ばれた形にはならない。
 */
export function homeNav(store: AppStore, active: 'puzzle' | 'learn'): HTMLElement {
  const buttons = ITEMS.map(({ id, label, action, go }) => {
    const b = h('button', { class: 'home-nav-item', type: 'button', 'data-nav': id }, navIcon(id), h('span', {}, label));
    if (action) b.setAttribute('data-action', action);
    if (id === active) b.setAttribute('aria-current', 'page');
    b.addEventListener('click', () => go(store));
    return b;
  });
  return h('nav', { class: 'home-nav', 'aria-label': 'ホーム' }, ...buttons);
}
