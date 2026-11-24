import { CATALOG } from '../../board/catalog';
import type { PlacedPart } from '../../board/model';
import { h } from '../dom';

/** 操作パネルに出す選択中のもの。部品か配線(配線は回せない)。 */
export type OpBarTarget = { kind: 'part'; part: PlacedPart } | { kind: 'wire' };

export interface OpBar {
  /** 操作パネル(`.edit-panel`)。トレイの場所(`.tray`)に入れる。表示の切り替えは親の `.editing` で行う。 */
  el: HTMLElement;
  /** 選択中のものを表示する。null なら中身を空にする(パネル自体は親が隠す)。 */
  show(target: OpBarTarget | null): void;
  /** 操作できなかった理由を一時的に出す。 */
  notice(message: string): void;
  destroy(): void;
}

/**
 * 選択中の部品・配線の操作パネル。
 * 1 行目: 部品名と値のスライダ(`valueEl`。値のない部品では部品名だけ)。2 行目: 回転・削除・選択をやめる。
 */
export function createOpBar(
  handlers: { onRotate(): void; onDelete(): void; onClose(): void },
  valueEl: HTMLElement,
): OpBar {
  const name = h('span', { class: 'opbar-name' });
  const rotate = h('button', { class: 'btn', type: 'button', 'aria-label': '回転' }, '↻ 回転');
  const del = h('button', { class: 'btn', type: 'button', 'aria-label': '削除' }, '削除');
  const close = h('button', { class: 'btn', type: 'button', 'aria-label': '選択をやめる' }, '✕ 選択をやめる');
  const el = h(
    'div',
    { class: 'edit-panel' },
    h('div', { class: 'edit-row' }, name, valueEl),
    h('div', { class: 'edit-row edit-actions' }, rotate, del, close),
  );
  rotate.addEventListener('click', () => handlers.onRotate());
  del.addEventListener('click', () => handlers.onDelete());
  close.addEventListener('click', () => handlers.onClose());

  let base = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return {
    el,
    show(target) {
      clearTimer();
      el.classList.remove('noticing');
      if (!target) {
        base = '';
        name.textContent = '';
        name.classList.remove('warn');
        return;
      }
      rotate.hidden = target.kind === 'wire';
      if (target.kind === 'wire') {
        base = '配線';
      } else {
        const { part } = target;
        base = CATALOG[part.type].label; // 値はスライダの行(valueSlider)に出す
      }
      name.textContent = base;
      name.classList.remove('warn');
    },
    notice(message) {
      clearTimer();
      name.textContent = message;
      name.classList.add('warn');
      el.classList.add('noticing'); // 理由を出す間はスライダを隠して名前欄を広げる
      timer = setTimeout(() => {
        name.textContent = base;
        name.classList.remove('warn');
        el.classList.remove('noticing');
        timer = undefined;
      }, 1600);
    },
    destroy: clearTimer,
  };
}
