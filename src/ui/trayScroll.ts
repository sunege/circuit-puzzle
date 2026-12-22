import { h } from './dom';

/** マウスのホイール(縦)でも横にスクロールする。その向きの端まで来ていれば、外側の箱のスクロールに任せる。 */
export function wheelToHorizontal(el: HTMLElement): void {
  el.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return;
      const max = el.scrollWidth - el.clientWidth;
      if (e.deltaY < 0 ? el.scrollLeft < 1 : el.scrollLeft > max - 1) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
}

/** 横にあふれた行の、続きがある側に `.more-left` / `.more-right`(端のぼかし)を付ける。中身を替えたら refresh を呼ぶ。 */
export function watchOverflow(scrollEl: HTMLElement, onChange?: (moreLeft: boolean, moreRight: boolean) => void): { refresh(): void; destroy(): void } {
  const refresh = (): void => {
    const max = scrollEl.scrollWidth - scrollEl.clientWidth;
    const moreL = max > 1 && scrollEl.scrollLeft > 1;
    const moreR = max > 1 && scrollEl.scrollLeft < max - 1;
    scrollEl.classList.toggle('more-left', moreL);
    scrollEl.classList.toggle('more-right', moreR);
    onChange?.(moreL, moreR);
  };
  scrollEl.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refresh) : null;
  observer?.observe(scrollEl);
  return {
    refresh,
    destroy: () => {
      window.removeEventListener('resize', refresh);
      observer?.disconnect();
    },
  };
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
  const { refresh, destroy } = watchOverflow(scrollEl, (moreL, moreR) => {
    left.hidden = !moreL;
    right.hidden = !moreR;
  });
  return { el, refresh, destroy };
}
