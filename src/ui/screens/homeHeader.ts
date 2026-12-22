import { createCoinChip } from '../coins';
import { headerIcon } from '../deskIcons';
import { h } from '../dom';
import type { AppStore } from '../state';
import { shouldShowIntro } from '../../game/progress';
import { openDataSheet } from './dataSheet';
import { homeNav } from './homeNav';
import { openIntroSheet } from './introSheet';

export interface HomeHeader {
  el: HTMLElement;
  /** 画面の下に置く行き先のバー(狭い画面だけ見える)。画面の最後に足す。 */
  bottomNav: HTMLElement;
  /** コインの表示を変える。 */
  setCoins(coins: number): void;
  /** 新しいセーブなら、はじめての案内を出す(画面を載せたあとに呼ぶ。T279)。 */
  showIntroIfNew(): void;
  /** 開いている設定のシートを閉じる(画面の後片付け)。 */
  destroy(): void;
}

/**
 * パズルの一覧と学ぶの一覧のヘッダー(T239・T370): 「回路パズル」・行き先の 4 つ(幅 760 px 以上。homeNav)・コイン・設定(歯車の絵)。
 * host は設定のシートを重ねる画面。active は今いる一覧。
 */
export function homeHeader(store: AppStore, host: () => HTMLElement, active: 'puzzle' | 'learn'): HomeHeader {
  const coins = createCoinChip(store.getState().save.coins);
  const settings = h('button', { class: 'btn btn-icon home-gear', type: 'button', 'aria-label': '設定' }, headerIcon('settings'));
  let sheet: { close(): void } | null = null;
  settings.addEventListener('click', () => {
    sheet?.close();
    sheet = openDataSheet(host(), store);
  });
  return {
    el: h('header', { class: 'header home-header' }, h('h1', { class: 'header-title' }, '回路パズル'), homeNav(store, active), coins.el, settings),
    bottomNav: homeNav(store, active),
    setCoins: (n) => coins.set(n),
    showIntroIfNew: () => {
      if (!shouldShowIntro(store.getState().save)) return;
      sheet?.close();
      sheet = openIntroSheet(host(), store);
    },
    destroy: () => sheet?.close(),
  };
}
