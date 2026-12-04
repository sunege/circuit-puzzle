// グラフの開閉(狭い画面。広い画面では開閉ボタンを CSS で隠す)。play.ts の行数のため分けた。
export interface GraphToggle {
  isOpen(): boolean;
  set(open: boolean): void;
}

export function createGraphToggle(graph: HTMLElement, toggle: HTMLElement): GraphToggle {
  let open = true;
  const set = (v: boolean): void => {
    open = v;
    graph.classList.toggle('collapsed', !open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'グラフを隠す' : 'グラフを見る');
    toggle.textContent = open ? '▾' : '▸';
  };
  toggle.addEventListener('click', () => set(!open));
  return { isOpen: () => open, set };
}
