import { clampView, fitView, panBy, zoomAt } from './viewState';
import type { ViewState } from './viewState';
import type { Rect } from './geometry';

export interface Viewport {
  /** 盤面全体が収まる表示に戻す。 */
  fit(): void;
  getView(): ViewState;
  destroy(): void;
}

interface Pt {
  x: number;
  y: number;
}

/**
 * svg の表示範囲(viewBox)を管理する。
 * - 2 本指のピンチで拡大縮小、2 本指のドラッグでスクロール
 * - ホイールで拡大縮小。スペースキー + ドラッグかマウス中ボタンのドラッグでスクロール
 * 1 本指の操作は扱わない(T11 以降の編集に使う)。ただし 2 本指・中ボタン・スペース + ドラッグの
 * pointerdown では stopImmediatePropagation するので、編集用のハンドラはこの後に登録すること。
 */
export function createViewport(svg: SVGSVGElement, bounds: Rect): Viewport {
  let view: ViewState = { scale: 1, x: bounds.x, y: bounds.y };
  let fitted = true; // ユーザーが触るまでは、サイズが変わるたびに全体表示にする
  let size = { w: 0, h: 0 };

  const apply = (): void => {
    if (size.w <= 0 || size.h <= 0) return;
    view = clampView(view, bounds, size);
    svg.setAttribute('viewBox', `${view.x} ${view.y} ${size.w / view.scale} ${size.h / view.scale}`);
  };

  const measure = (): void => {
    const r = svg.getBoundingClientRect();
    size = { w: r.width, h: r.height };
    if (fitted && size.w > 0 && size.h > 0) view = fitView(bounds, size);
    apply();
  };

  const fit = (): void => {
    fitted = true;
    if (size.w > 0 && size.h > 0) view = fitView(bounds, size);
    apply();
  };

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const touch = (next: ViewState): void => {
    fitted = false;
    view = next;
    apply();
  };

  // ---- ホイール ----
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : 1; // 行単位のホイールは px に直す
    const dy = Math.max(-200, Math.min(200, e.deltaY * unit));
    const k = e.ctrlKey ? 0.01 : 0.0015; // トラックパッドのピンチは ctrlKey 付きで来る
    touch(zoomAt(view, Math.exp(-dy * k), local(e)));
  };

  // ---- ポインタ ----
  const pointers = new Map<number, Pt>();
  let mode: 'none' | 'pan' | 'pinch' = 'none';
  let spaceDown = false;
  let last: Pt = { x: 0, y: 0 }; // pan の直前の位置
  let pinchMid: Pt = { x: 0, y: 0 };
  let pinchDist = 1;

  const pinchState = (): { mid: Pt; dist: number } => {
    const [a, b] = [...pointers.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) };
  };

  const onDown = (e: PointerEvent): void => {
    pointers.set(e.pointerId, local(e));
    if (pointers.size >= 2) {
      mode = 'pinch';
      const st = pinchState();
      pinchMid = st.mid;
      pinchDist = Math.max(st.dist, 1);
      e.stopImmediatePropagation();
      svg.setPointerCapture(e.pointerId);
    } else if (e.button === 1 || (spaceDown && e.button === 0)) {
      mode = 'pan';
      last = local(e);
      e.preventDefault();
      e.stopImmediatePropagation();
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('panning');
    }
  };

  const onMove = (e: PointerEvent): void => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, local(e));
    if (mode === 'pinch' && pointers.size >= 2) {
      const st = pinchState();
      const factor = st.dist / pinchDist;
      let next = panBy(view, st.mid.x - pinchMid.x, st.mid.y - pinchMid.y);
      next = zoomAt(next, factor, st.mid);
      touch(next);
      pinchMid = st.mid;
      pinchDist = Math.max(st.dist, 1);
    } else if (mode === 'pan') {
      const p = local(e);
      touch(panBy(view, p.x - last.x, p.y - last.y));
      last = p;
    }
  };

  const onUp = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) mode = 'none';
    else if (mode === 'pinch' && pointers.size < 2) mode = 'none'; // 残った 1 本では動かさない
    if (mode === 'none') svg.classList.remove('panning');
  };

  // ---- スペースキー ----
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      spaceDown = true;
      svg.classList.add('pan-ready');
    }
  };
  const onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      spaceDown = false;
      svg.classList.remove('pan-ready');
    }
  };

  svg.addEventListener('wheel', onWheel, { passive: false });
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // 中ボタンのドラッグでブラウザの自動スクロールが始まらないように
  svg.addEventListener('mousedown', (e) => {
    if (e.button === 1) e.preventDefault();
  });

  const ro = new ResizeObserver(measure);
  ro.observe(svg);
  measure();

  return {
    fit,
    getView: () => view,
    destroy() {
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
