import { h } from '../dom';

/** 段階ヒントの見出し(方針 → 並べ方 → 値の目安)。 */
const STEP_LABELS = ['方針', '並べ方', '値の目安'];

/** 開いた段数を 1〜hints.length に収める。 */
export function clampShown(total: number, shown: number): number {
  return Math.max(1, Math.min(total, Math.floor(shown)));
}

/**
 * 「ヒント」シートの本文(T36)。`shown` 段目までを出し、「次のヒントを見る」で 1 つずつ足す。
 * 前のヒントは残し、最後まで出したらボタンを消す。足すたびに `onReveal(新しい段数)` を呼ぶ。
 * `onGhost` があれば、最後まで出したところで「盤に置き場所を出す」(`.hint-ghost-on`。T64)に替わる。
 */
export function hintBody(
  hints: readonly string[],
  shown: number,
  onReveal: (shown: number) => void,
  onGhost?: () => void,
): HTMLElement {
  const total = hints.length;
  let count = clampShown(total, shown);

  const counter = h('p', { class: 'hint-count', 'aria-live': 'polite' });
  const list = h('ol', { class: 'hint-list' });
  const next = h('button', { class: 'btn hint-next', type: 'button' }, '次のヒントを見る');
  const ghost = h('button', { class: 'btn hint-ghost-on', type: 'button' }, 'ボードに置き場所を出す');
  ghost.addEventListener('click', () => onGhost?.());
  const root = h('div', { class: 'hint-body' }, counter, list, next);

  const item = (i: number): HTMLElement =>
    h('li', { class: 'hint-step' }, h('span', { class: 'hint-label' }, `${i + 1}. ${STEP_LABELS[i] ?? ''}`), h('p', { class: 'hint-text' }, hints[i]));

  const sync = (): void => {
    counter.textContent = `ヒント ${count} / ${total}`;
    if (count >= total) {
      next.remove();
      if (onGhost && !ghost.isConnected) root.append(ghost);
    }
  };

  for (let i = 0; i < count; i++) list.append(item(i));
  sync();

  next.addEventListener('click', () => {
    if (count >= total) return;
    list.append(item(count));
    count += 1;
    sync();
    onReveal(count);
    if (count >= total) {
      // ボタンが消えるので、フォーカスを「置き場所」(なければシートの「閉じる」)へ移す
      (onGhost ? ghost : root.closest('.sheet')?.querySelector<HTMLElement>('.sheet-actions .btn'))?.focus();
    } else {
      next.focus();
    }
  });

  return root;
}
