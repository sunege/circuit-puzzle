import { h } from '../dom';
import { gotoLearn, gotoStageSelect } from '../state';
import type { AppStore } from '../state';

/** ホームの「パズル | 学ぶ」の切り替え(T142)。 */
export function homeTabs(store: AppStore, active: 'puzzle' | 'learn'): HTMLElement {
  const tab = (id: 'puzzle' | 'learn', label: string, go: () => void): HTMLElement => {
    const b = h('button', { class: id === active ? 'home-tab active' : 'home-tab', type: 'button' }, label);
    if (id === active) b.setAttribute('aria-current', 'page');
    b.addEventListener('click', go);
    return b;
  };
  return h(
    'nav',
    { class: 'home-tabs', 'aria-label': 'ホーム' },
    tab('puzzle', 'パズル', () => gotoStageSelect(store)),
    tab('learn', '学ぶ', () => gotoLearn(store)),
  );
}
