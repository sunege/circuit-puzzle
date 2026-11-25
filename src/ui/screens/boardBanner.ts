import { h } from '../dom';

export interface BoardBanner {
  el: HTMLElement;
  /** 知らせ(支給の知らせなど)を ms ミリ秒出す。案内より優先する。 */
  toast(text: string, ms: number): void;
  /** 盤面の案内(「盤面をタップして置く」・置けなかった理由)。null で消す。warn は赤。 */
  setHint(message: string | null, warn: boolean): void;
  destroy(): void;
}

/**
 * 盤の上端中央に重ねる 1 行のバナー(`.board-banner`)。目標文を置き換えずに知らせを出す。
 * 優先順は 知らせ > 盤面の案内。指の操作は下の盤へ通す(pointer-events: none)。
 */
export function createBoardBanner(): BoardBanner {
  const el = h('div', { class: 'board-banner', role: 'status', 'aria-live': 'polite', hidden: '' });
  let toastText = '';
  let toastTimer = 0;
  let hint: { message: string; warn: boolean } | null = null;

  const sync = (): void => {
    const notice = toastText ? { message: toastText, warn: false } : hint;
    el.hidden = notice === null;
    el.textContent = notice?.message ?? '';
    el.classList.toggle('warn', notice?.warn === true);
  };

  return {
    el,
    toast(text, ms) {
      window.clearTimeout(toastTimer);
      toastText = text;
      sync();
      toastTimer = window.setTimeout(() => {
        toastText = '';
        toastTimer = 0;
        sync();
      }, ms);
    },
    setHint(message, warn) {
      hint = message === null ? null : { message, warn };
      sync();
    },
    destroy() {
      window.clearTimeout(toastTimer);
    },
  };
}
