// 信号源のシートの、数の欄の理由の文(読めない・範囲の外)。欄のすぐ下に 1 つだけ出す。
// 欄から離れる押し下げの途中で行がずれると、押したボタンの click が届かない。出し入れは、指を離して click が済んでからにする。
import { h } from './dom';

export interface SourceNotes {
  /** 理由の文を出す場所を作る。 */
  slot(): HTMLElement;
  /** 理由を出す。出すまでの間に stale() が true になったら(ほかの操作で値が変わったら)出さない。 */
  say(slot: HTMLElement, text: string, stale: () => boolean): void;
  /** 出ている理由を消す(まだ出していない理由は残す)。 */
  clear(): void;
}

/** root: 押し下げを見張るシートの中身。 */
export function createSourceNotes(root: HTMLElement): SourceNotes {
  const slots: HTMLElement[] = [];
  let shown: HTMLElement | null = null; // 出しておく場所(null なら全部消す)
  let waiting: { slot: HTMLElement; text: string; stale: () => boolean } | null = null;
  let down = false;
  const apply = (): void => {
    if (down) return;
    const next = waiting && !waiting.stale() ? waiting : null;
    waiting = null;
    if (next) shown = next.slot;
    for (const s of slots) if (s !== shown) s.textContent = '';
    if (!next) return;
    next.slot.textContent = next.text;
    next.slot.scrollIntoView({ block: 'nearest' }); // 下の「閉じる」の帯に隠れない所まで(scroll-margin)
  };
  const later = (): void => void setTimeout(apply, 0);
  const up = (): void => {
    down = false;
    later();
  };
  root.addEventListener('pointerdown', () => {
    down = true;
    window.addEventListener('pointerup', up, { once: true });
    window.addEventListener('pointercancel', up, { once: true });
  }, true);
  return {
    slot() {
      const el = h('p', { class: 'lab-error src-note', role: 'status' });
      slots.push(el);
      return el;
    },
    say(slot, text, stale) {
      waiting = { slot, text, stale };
      later();
    },
    clear() {
      shown = null;
      later();
    },
  };
}
