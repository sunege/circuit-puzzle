// ショップの −/＋ の行(T37)。値の格子の選んだチップの下に差し込む。作り直さず、update で中身だけ変える。
import { itemLabel } from '../../board/items';
import type { ItemKey } from '../../board/items';
import { h } from '../dom';
import { stepperState } from '../valueGridModel';

const HOLD_DELAY_MS = 400;
const REPEAT_MS = 120;

export interface StepperView {
  key: ItemKey;
  price: number;
  coins: number;
  owned: number;
  /** 売れる数(省略時は owned)。トレイから買うときは盤に置いた分を除く(T40)。 */
  sellable?: number;
  purchasable: boolean;
  /** 情報の行の後ろに足す注意(「この面では使えません」など)。 */
  note: string;
}

export interface ShopStepper {
  el: HTMLElement;
  update(view: StepperView): void;
  destroy(): void;
}

/**
 * 「[−5] [−1] 手持ち N [＋1] [＋5]」と「抵抗 10 kΩ ・ 5 コイン」の 2 段。
 * onStep(key, n) は n 個買う(n > 0)か売る(n < 0)。±1 は長押しで繰り返し、押せなくなったら止まる。
 */
export function createShopStepper(onStep: (key: ItemKey, n: number) => void): ShopStepper {
  let view: StepperView | null = null;
  const count = h('span', { class: 'shop-step-count', 'aria-live': 'polite' });
  const info = h('span', { class: 'shop-step-text' });
  const note = h('span', { class: 'shop-step-note' });
  const timers: { hold: number | null; repeat: number | null } = { hold: null, repeat: null };

  function stop(): void {
    if (timers.hold !== null) window.clearTimeout(timers.hold);
    if (timers.repeat !== null) window.clearInterval(timers.repeat);
    timers.hold = null;
    timers.repeat = null;
  }

  function step(n: number, btn: HTMLButtonElement): boolean {
    if (!view || btn.disabled) return false;
    onStep(view.key, n);
    return !btn.disabled;
  }

  function button(n: number, label: string, aria: string, repeat: boolean): HTMLButtonElement {
    const btn = h('button', { class: `btn shop-step-btn${n > 0 ? ' buy' : ''}`, type: 'button', 'aria-label': aria }, label);
    let repeated = false;
    btn.addEventListener('click', (e) => {
      // 長押しで繰り返したあとの click は数えない(キーボードの click は数える)。
      if (repeated && e.detail !== 0) {
        repeated = false;
        return;
      }
      step(n, btn);
    });
    if (repeat) {
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || btn.disabled) return;
        stop();
        repeated = false;
        timers.hold = window.setTimeout(() => {
          timers.hold = null;
          repeated = true;
          if (!step(n, btn)) return;
          timers.repeat = window.setInterval(() => {
            if (!step(n, btn)) stop();
          }, REPEAT_MS);
        }, HOLD_DELAY_MS);
      });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) btn.addEventListener(ev, stop);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    return btn;
  }

  const sell5 = button(-5, '−5', '5 個売る', false);
  const sell1 = button(-1, '−1', '1 個売る', true);
  const buy1 = button(1, '＋1', '1 個買う', true);
  const buy5 = button(5, '＋5', '5 個買う', false);

  const el = h(
    'div',
    { class: 'shop-step' },
    h('div', { class: 'shop-step-row' }, sell5, sell1, count, buy1, buy5),
    h('div', { class: 'shop-step-info' }, info, note),
  );

  return {
    el,
    update(v) {
      view = v;
      const s = stepperState(v.purchasable, v.coins, v.price, v.sellable ?? v.owned);
      buy1.disabled = !s.buy1;
      buy5.disabled = !s.buy5;
      sell1.disabled = !s.sell1;
      sell5.disabled = !s.sell5;
      count.textContent = `手持ち ${v.owned}`;
      info.textContent = `${itemLabel(v.key)} ・ ${v.price} コイン`;
      note.textContent = v.note;
    },
    destroy: stop,
  };
}
