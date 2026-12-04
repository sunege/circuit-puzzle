import { h } from '../dom';
import { addCoins, setUnlockAll } from '../state';
import type { AppStore } from '../state';

/** デバッグの欄を出すか。開発時、または URL のクエリに `debug` があるとき(`?debug`・`?debug=1`)。 */
export function debugEnabled(search: string, dev: boolean): boolean {
  return dev || new URLSearchParams(search).has('debug');
}

/**
 * 設定のシートのデバッグの欄(T79): 全開放・コイン +1000。
 * onSaveChanged は全開放・コインのあと(書き出しの欄の書き直し用)に呼ぶ。
 */
export function debugSection(
  store: AppStore,
  hooks: { onSaveChanged(): void },
): HTMLElement {
  const unlock = h('button', { class: 'btn', type: 'button' });
  const paint = (): void => {
    const on = store.getState().save.debugUnlockAll === true;
    unlock.setAttribute('aria-pressed', String(on));
    unlock.classList.toggle('btn-primary', on);
    unlock.textContent = on ? '全開放中' : '全開放';
  };
  paint();
  unlock.addEventListener('click', () => {
    setUnlockAll(store, store.getState().save.debugUnlockAll !== true);
    paint();
    hooks.onSaveChanged();
  });

  const coin = h('button', { class: 'btn', type: 'button' }, 'コイン +1000');
  coin.addEventListener('click', () => {
    addCoins(store, 1000);
    hooks.onSaveChanged();
  });

  return h('div', { class: 'debug-section' }, h('p', { class: 'data-label' }, 'デバッグ'), unlock, coin);
}
