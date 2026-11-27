import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { addCoins, resetSave, setUnlockAll } from '../state';
import type { AppStore } from '../state';

/** デバッグの欄を出すか。開発時、または URL のクエリに `debug` があるとき(`?debug`・`?debug=1`)。 */
export function debugEnabled(search: string, dev: boolean): boolean {
  return dev || new URLSearchParams(search).has('debug');
}

/**
 * 設定のシートのデバッグの欄(T79): 全開放・コイン +1000・セーブデータ消去。
 * host は確認ダイアログを重ねる先、onSaveChanged は全開放の付け外しのあと(書き出しの欄の書き直し用)、
 * onReset はセーブ消去のあと(シートを閉じる用)に呼ぶ。
 */
export function debugSection(
  host: HTMLElement,
  store: AppStore,
  hooks: { onSaveChanged(): void; onReset(): void },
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

  const wipe = h('button', { class: 'btn danger', type: 'button' }, 'セーブデータ消去');
  let confirming = false;
  wipe.addEventListener('click', () => {
    if (confirming) return;
    confirming = true;
    void confirmDialog(host, '進行・手持ち・コイン・実験室の盤面がすべて消えます。元に戻せません', '消去する')
      .then((ok) => {
        if (!ok) return;
        resetSave(store);
        hooks.onReset();
      })
      .finally(() => {
        confirming = false;
      });
  });

  return h('div', { class: 'debug-section' }, h('p', { class: 'data-label' }, 'デバッグ'), unlock, coin, wipe);
}
