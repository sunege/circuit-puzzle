import { h } from './dom';

export interface CoinChip {
  el: HTMLElement;
  set(coins: number): void;
}

/** 所持コインの表示(ヘッダー用)。onClick を渡すとボタン(`button.coin-chip`)になる(T80)。 */
export function createCoinChip(coins: number, onClick?: () => void): CoinChip {
  const num = h('span', { class: 'coin-num' });
  const mark = h('span', { class: 'coin-mark', 'aria-hidden': 'true' }, '●');
  const el = onClick
    ? h('button', { class: 'coins coin-chip', type: 'button' }, mark, num, h('span', { class: 'coin-go', 'aria-hidden': 'true' }, '›'))
    : h('span', { class: 'coins' }, mark, num);
  if (onClick) el.addEventListener('click', onClick);
  const set = (n: number): void => {
    num.textContent = String(n);
    el.setAttribute('aria-label', onClick ? `ショップを開く(${n} コイン)` : `所持コイン ${n}`);
  };
  set(coins);
  return { el, set };
}
