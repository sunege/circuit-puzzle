// 指のドラッグの拡大鏡(T375)。画面の上端に固定し、左右は指についていく。盤の SVG を複製して見せる。
import { h } from '../dom';
import { CELL } from './geometry';
import type { Rect } from './geometry';
import { s } from './svg';

export const LOUPE_W = 168;
export const LOUPE_H = 104;
/** 画面の端からの余白。 */
const MARGIN = 4;
/** 指の先と窓の下端の間がこれより狭ければ、指と反対側の端へ逃がす。 */
const GAP = 36;
const MAX_SCALE = 1.4;

/** 窓の左上(画面 px)。safeTop は画面の上の使えない幅(ノッチなど)。 */
export function placeLoupe(fingerX: number, fingerY: number, winW: number, safeTop = 0): { x: number; y: number } {
  const y = safeTop + MARGIN;
  const max = Math.max(MARGIN, winW - LOUPE_W - MARGIN);
  if (fingerY - GAP >= y + LOUPE_H) return { x: Math.max(MARGIN, Math.min(max, fingerX - LOUPE_W / 2)), y };
  return { x: fingerX > winW / 2 ? MARGIN : max, y };
}

/** 倍率(ワールド座標 1 あたりの画面 px)。範囲に横 2 マス・縦 1 マスを足したものが窓に入る大きさで、上限は 1.4。 */
export function loupeScale(box: Rect): number {
  return Math.min(MAX_SCALE, LOUPE_W / (box.w + 2 * CELL), LOUPE_H / (box.h + CELL));
}

export interface Loupe {
  /** 指の位置(画面 px)と、中央に入れる範囲(ワールド座標)。盤の絵は次のフレームで 1 回だけ写す。 */
  show(finger: { x: number; y: number }, box: Rect): void;
  hide(): void;
  destroy(): void;
}

export function createLoupe(source: SVGSVGElement): Loupe {
  const svg = s('svg', { class: 'board-svg' });
  const el = h('div', { class: 'touch-loupe', 'aria-hidden': 'true', hidden: '' }, svg);
  el.style.width = `${LOUPE_W}px`;
  el.style.height = `${LOUPE_H}px`;
  document.body.append(el);

  let next: { finger: { x: number; y: number }; box: Rect } | null = null;
  let frame = 0;

  const paint = (): void => {
    frame = 0;
    if (!next) return;
    const { finger, box } = next;
    const scale = loupeScale(box);
    const w = LOUPE_W / scale;
    const height = LOUPE_H / scale;
    svg.setAttribute('viewBox', `${box.x + box.w / 2 - w / 2} ${box.y + box.h / 2 - height / 2} ${w} ${height}`);
    svg.replaceChildren(...Array.from(source.childNodes, (n) => n.cloneNode(true)));
    el.hidden = false;
    // CSS の top は安全域の分だけ下がっている(出している間だけ読める)
    const safeTop = el.offsetTop;
    const p = placeLoupe(finger.x, finger.y, window.innerWidth, safeTop);
    el.style.transform = `translate(${p.x}px, ${p.y - safeTop}px)`;
  };

  const hide = (): void => {
    next = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (el.hidden) return;
    el.hidden = true;
    svg.replaceChildren();
  };

  return {
    show(finger, box) {
      next = { finger: { ...finger }, box };
      if (!frame) frame = requestAnimationFrame(paint);
    },
    hide,
    destroy() {
      hide();
      el.remove();
    },
  };
}
