import { h } from './dom';
import { dockOverlay } from './layout';

/**
 * 確認ダイアログ。host の上に重ねて出し、OK なら true、キャンセル(外側のタップ・Esc も)なら false で解決する。
 * ブラウザの confirm() は自動操作やスマホのアプリ内表示で扱いにくいので使わない。
 */
export function confirmDialog(host: HTMLElement, message: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ok = h('button', { class: 'btn btn-danger', type: 'button' }, okLabel);
    const cancel = h('button', { class: 'btn', type: 'button' }, 'キャンセル');
    const box = h(
      'div',
      { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true' },
      h('p', { class: 'dialog-message' }, message),
      h('div', { class: 'dialog-actions' }, cancel, ok),
    );
    const overlay = h('div', { class: 'dialog-overlay' }, box);

    let undock = (): void => {};
    const close = (result: boolean): void => {
      window.removeEventListener('keydown', onKey, true);
      undock();
      overlay.remove();
      resolve(result);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      } else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') {
        e.stopPropagation(); // 後ろの盤面のキー操作(Delete など)に渡さない
      }
    };
    ok.addEventListener('click', () => close(true));
    cancel.addEventListener('click', () => close(false));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(false);
    });
    window.addEventListener('keydown', onKey, true);
    host.append(overlay);
    // 広い画面の play では右の列の下部に寄せる(T34)
    undock = dockOverlay(host, overlay, box);
    cancel.focus();
  });
}
