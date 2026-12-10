// つまみにさわっている間、盤のその部品を目立たせる(T285)。盤は描き直されるので、描き直しのたびに付け直す。
export interface PartHighlight {
  set(partId: string | null): void;
  destroy(): void;
}

const CLASS = 'knob-hl';

export function createPartHighlight(svg: SVGSVGElement): PartHighlight {
  let id: string | null = null;
  const apply = (): void => {
    svg.querySelectorAll(`.${CLASS}`).forEach((e) => e.classList.remove(CLASS));
    if (id === null) return;
    const key = CSS.escape(id);
    svg.querySelectorAll(`g.part[data-part="${key}"], .pot-body[data-part="${key}"]`).forEach((e) => e.classList.add(CLASS));
  };
  const observer = new MutationObserver(() => id !== null && apply()); // 子の付け替えだけ見る(class の変更では呼ばれない)
  observer.observe(svg, { childList: true });
  return {
    set(next) {
      id = next;
      apply();
    },
    destroy() {
      observer.disconnect();
      id = null;
      apply();
    },
  };
}
