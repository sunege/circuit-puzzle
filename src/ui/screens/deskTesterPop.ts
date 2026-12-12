// テスターのポップオーバー(T303)の中身(液晶ふうの読み)と置き場所。測る相手の飾りを隠さないように置く。
import type { Reading } from '../deskTester';
import { h } from '../dom';
import { POPOVER_GAP } from '../popoverPlace';
import type { AnchorRect } from '../popover';

export const TESTER_POP_WIDTH = 280;

export interface TesterBody {
  el: HTMLElement;
  /** 「測る物を押してください」など、文だけを出す。 */
  say(text: string): void;
  /** 液晶に読みを出す。 */
  show(reading: Reading): void;
}

export function createTesterBody(): TesterBody {
  const el = h('div', { 'aria-live': 'polite' });
  return {
    el,
    say: (text) => el.replaceChildren(h('p', { class: 'desk-fact' }, text)),
    show: ({ value, note }) => {
      const noteEl = note ? h('p', { class: 'desk-lcd-note' }, note) : null;
      el.replaceChildren(h('div', { class: 'desk-lcd' }, h('p', { class: 'desk-lcd-value' }, value), ...(noteEl ? [noteEl] : [])));
    },
  };
}

/**
 * 帯では、折り返した 2 段目も隠さないように並び全体の下に出す。
 * 両脇の棚(side)では、押したボタンの高さで棚の内側の横に出す。
 */
export function testerAnchor(btn: HTMLElement, items: HTMLElement, side: boolean): AnchorRect {
  const b = btn.getBoundingClientRect();
  if (!side) {
    const all = items.getBoundingClientRect();
    return { left: b.left, width: b.width, top: all.top, height: all.height };
  }
  const left = btn.closest('.desk-shelf.right') ? b.left - POPOVER_GAP - TESTER_POP_WIDTH : b.right + POPOVER_GAP;
  return { left, width: TESTER_POP_WIDTH, top: b.top - POPOVER_GAP, height: 0 };
}
