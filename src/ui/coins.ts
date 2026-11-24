import { h } from './dom';

export interface CoinChip {
  el: HTMLElement;
  set(coins: number): void;
}

/** 所持コインの表示(ヘッダー用)。 */
export function createCoinChip(coins: number): CoinChip {
  const num = h('span', { class: 'coin-num' });
  const el = h('span', { class: 'coins' }, h('span', { class: 'coin-mark', 'aria-hidden': 'true' }, '●'), num);
  const set = (n: number): void => {
    num.textContent = String(n);
    el.setAttribute('aria-label', `所持コイン ${n}`);
  };
  set(coins);
  return { el, set };
}
