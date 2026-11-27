import { h } from './dom';

/** マウスのホイール(縦)でも横にスクロールする。 */
export function wheelToHorizontal(el: HTMLElement): void {
  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
}

/** 行の両端に重ねる ‹ › ボタン(`.tray-scroll`)と、続きがあることを示すぼかし。広い画面では折り返すので出ない。 */
export function createScroller(scrollEl: HTMLElement, className: string): { el: HTMLElement; refresh(): void; destroy(): void } {
  const mk = (dir: -1 | 1): HTMLButtonElement => {
    const b = h(
      'button',
      { class: `tray-scroll ${dir < 0 ? 'left' : 'right'}`, type: 'button', 'aria-label': dir < 0 ? '左へ' : '右へ', hidden: '' },
      dir < 0 ? '‹' : '›',
    );
    b.addEventListener('click', () => scrollEl.scrollBy({ left: dir * scrollEl.clientWidth * 0.8, behavior: 'smooth' }));
    return b;
  };
  const left = mk(-1);
  const right = mk(1);
  const el = h('div', { class: `tray-scroller ${className}` }, scrollEl, left, right);
  const refresh = (): void => {
    const max = scrollEl.scrollWidth - scrollEl.clientWidth;
    const moreL = max > 1 && scrollEl.scrollLeft > 1;
    const moreR = max > 1 && scrollEl.scrollLeft < max - 1;
    left.hidden = !moreL;
    right.hidden = !moreR;
    scrollEl.classList.toggle('more-left', moreL);
    scrollEl.classList.toggle('more-right', moreR);
  };
  scrollEl.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refresh).observe(scrollEl);
  return { el, refresh, destroy: () => window.removeEventListener('resize', refresh) };
}
