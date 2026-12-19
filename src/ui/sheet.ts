import { h } from './dom';
import { dockOverlay } from './layout';

export interface SheetAction {
  label: string;
  primary?: boolean;
  /** シートを閉じてから呼ばれる。 */
  onClick(): void;
}

export interface SheetOptions {
  title: string;
  /** シートの箱に足すクラス(見た目の出し分け用)。 */
  className?: string;
  body: Node[];
  /** 下のボタンの列(空なら列ごと出さない)。 */
  actions: SheetAction[];
  /** 題の右の小さなボタン(T343)。 */
  corner?: SheetAction;
  /** Esc 以外のキーを先に受ける。使ったら true(後ろの画面にもブラウザにも渡さない。T343)。 */
  onKey?(e: KeyboardEvent): boolean;
  /** 外側のタップ・Esc で閉じたときに呼ばれる(ボタンで閉じたときは呼ばれない)。 */
  onDismiss?(): void;
  /** 外側のタップ・Esc で閉じる前に呼ぶ。true を返すと閉じない(結果シートをたたんでいる間など。T35)。 */
  interceptDismiss?(how: 'outside' | 'escape'): boolean;
  /** true の間は Esc 以外のキーを後ろの画面にも通す(たたんだ結果シートの間。T84)。 */
  passKeys?(): boolean;
}

export interface Sheet {
  el: HTMLElement;
  close(): void;
}

/**
 * host の上に重ねる下端のシート。ヒントと結果で使う。
 * 広い画面で host の画面に `.sheet-dock`(play の右の列)があれば、その列の下部に重ねる(T34)。
 */
export function openSheet(host: HTMLElement, opts: SheetOptions): Sheet {
  const buttonOf = (a: SheetAction, small = false): HTMLButtonElement => {
    const b = h('button', { class: `btn${a.primary ? ' btn-primary' : ''}${small ? ' sheet-corner' : ''}`, type: 'button' }, a.label);
    b.addEventListener('click', () => {
      close();
      a.onClick();
    });
    return b;
  };
  const buttons = opts.actions.map((a) => buttonOf(a));
  const title = h('h2', { class: 'sheet-title' }, opts.title);
  const box = h(
    'div',
    { class: opts.className ? `sheet ${opts.className}` : 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
    opts.corner ? h('div', { class: 'sheet-head' }, title, buttonOf(opts.corner, true)) : title,
    ...opts.body,
    buttons.length > 0 ? h('div', { class: 'sheet-actions' }, ...buttons) : null,
  );
  const overlay = h('div', { class: 'sheet-overlay' }, box);

  let closed = false;
  let undock = (): void => {};
  const close = (): void => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey, true);
    undock();
    overlay.remove();
  };
  const dismiss = (how: 'outside' | 'escape'): void => {
    if (closed) return;
    if (opts.interceptDismiss?.(how)) return;
    close();
    opts.onDismiss?.();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dismiss('escape');
    } else if (opts.onKey?.(e)) {
      e.preventDefault();
      e.stopPropagation();
    } else if (opts.passKeys?.()) {
      // 後ろの画面のキー操作に任せる
    } else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
      e.stopPropagation(); // 後ろの盤面のキー操作(Delete など)に渡さない
    }
  };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) dismiss('outside');
  });
  window.addEventListener('keydown', onKey, true);
  host.append(overlay);
  // 広い画面では右の列の下部に寄せる(盤とグラフは見えたまま)
  undock = dockOverlay(host, overlay, box);
  (buttons.find((_, i) => opts.actions[i].primary) ?? buttons[0])?.focus();

  return { el: overlay, close };
}
