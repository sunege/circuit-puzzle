import { LAB_STAGE_ID } from '../../stages/lab';
import { createCoinChip } from '../coins';
import { labIcon } from '../deskIcons';
import { h } from '../dom';
import { gotoShop, gotoStage } from '../state';
import type { AppStore } from '../state';
import { shouldShowIntro } from '../../game/progress';
import { openDataSheet } from './dataSheet';
import { openIntroSheet } from './introSheet';

export interface HomeHeader {
  el: HTMLElement;
  /** コインの表示を変える。 */
  setCoins(coins: number): void;
  /** 新しいセーブなら、はじめての案内を出す(画面を載せたあとに呼ぶ。T279)。 */
  showIntroIfNew(): void;
  /** 開いている設定のシートを閉じる(画面の後片付け)。 */
  destroy(): void;
}

/**
 * パズルの一覧と学ぶの一覧のヘッダー(T239): 「回路パズル」・コイン・実験室(電池と抵抗の回路の絵)・ショップ・⚙。
 * host は設定のシートを重ねる画面。
 */
export function homeHeader(store: AppStore, host: () => HTMLElement): HomeHeader {
  const coins = createCoinChip(store.getState().save.coins);
  const lab = h('button', { class: 'btn home-lab', type: 'button', 'data-action': 'open-lab', 'aria-label': '実験室' }, labIcon(), h('span', { class: 'home-lab-label' }, '実験室'));
  lab.addEventListener('click', () => gotoStage(store, LAB_STAGE_ID));
  const shop = h('button', { class: 'btn', type: 'button' }, 'ショップ');
  shop.addEventListener('click', () => gotoShop(store));
  const settings = h('button', { class: 'btn btn-icon', type: 'button', 'aria-label': '設定' }, '⚙');
  let sheet: { close(): void } | null = null;
  settings.addEventListener('click', () => {
    sheet?.close();
    sheet = openDataSheet(host(), store);
  });
  return {
    el: h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, lab, shop, settings),
    setCoins: (n) => coins.set(n),
    showIntroIfNew: () => {
      if (!shouldShowIntro(store.getState().save)) return;
      sheet?.close();
      sheet = openIntroSheet(host(), store);
    },
    destroy: () => sheet?.close(),
  };
}
