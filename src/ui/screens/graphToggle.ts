// グラフの開閉(狭い画面。広い画面では開閉ボタンを CSS で隠す)。play.ts の行数のため分けた。
export interface GraphToggle {
  isOpen(): boolean;
  set(open: boolean): void;
  /** 開閉の代わりに大小を切り替える相手(狭い画面の compactPlay。T374)。null で元の開閉に戻し、グラフは開いた状態になる。 */
  delegate(to: GraphToggleDelegate | null): void;
}

export interface GraphToggleDelegate {
  isOpen(): boolean;
  set(open: boolean): void;
}

export function createGraphToggle(graph: HTMLElement, toggle: HTMLElement): GraphToggle {
  let open = true;
  let other: GraphToggleDelegate | null = null;
  const setOwn = (v: boolean): void => {
    open = v;
    graph.classList.toggle('collapsed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'グラフを隠す' : 'グラフを見る');
    toggle.textContent = open ? '▾' : '▸';
  };
  const isOpen = (): boolean => (other ? other.isOpen() : open);
  const set = (v: boolean): void => (other ? other.set(v) : setOwn(v));
  toggle.addEventListener('click', () => set(!isOpen()));
  return {
    isOpen,
    set,
    delegate(to) {
      other = to;
      setOwn(true);
    },
  };
}
