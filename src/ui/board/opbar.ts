import { CATALOG } from '../../board/catalog';
import type { PlacedPart } from '../../board/model';
import { h } from '../dom';
import { formatValue } from '../format';

export interface OpBar {
  el: HTMLElement;
  /** 選択中の部品を表示する。null で隠す。 */
  show(part: PlacedPart | null): void;
  /** 操作できなかった理由を一時的に出す。 */
  notice(message: string): void;
  destroy(): void;
}

/** 選択中の部品の操作バー(回転・削除)。盤面の下端に重ねて出す。 */
export function createOpBar(handlers: { onRotate(): void; onDelete(): void }): OpBar {
  const name = h('span', { class: 'opbar-name' });
  const rotate = h('button', { class: 'btn', type: 'button', 'aria-label': '回転' }, '↻ 回転');
  const del = h('button', { class: 'btn', type: 'button', 'aria-label': '削除' }, '🗑 削除');
  const el = h('div', { class: 'opbar', hidden: '' }, name, rotate, del);
  rotate.addEventListener('click', () => handlers.onRotate());
  del.addEventListener('click', () => handlers.onDelete());

  let base = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return {
    el,
    show(part) {
      clearTimer();
      el.hidden = part === null;
      if (!part) return;
      const value = formatValue(part.type, part.value);
      base = value ? `${CATALOG[part.type].label} ${value}` : CATALOG[part.type].label;
      name.textContent = base;
      name.classList.remove('warn');
    },
    notice(message) {
      clearTimer();
      name.textContent = message;
      name.classList.add('warn');
      timer = setTimeout(() => {
        name.textContent = base;
        name.classList.remove('warn');
        timer = undefined;
      }, 1600);
    },
    destroy: clearTimer,
  };
}
