// 指(タッチ)のドラッグの間だけ、拡大鏡とガイド線を出す(T375)。指の位置を追い、盤の描き直しのたびに合わせる。
import { boardBounds } from './geometry';
import { createLoupe } from './loupe';
import { guideShapes } from './overlay';
import { aidTarget } from './touchAid';
import type { AidDrag, AidState } from './touchAid';

export interface TouchAidLayer {
  /** 盤面と重ね描きを描いたあとに呼ぶ(ガイド線は svg の描き直しで消える)。 */
  draw(drag: AidDrag | null, state: AidState): void;
  destroy(): void;
}

export function createTouchAid(svg: SVGSVGElement): TouchAidLayer {
  const loupe = createLoupe(svg);

  const clear = (): void => {
    loupe.hide();
    for (const el of Array.from(svg.querySelectorAll('.touch-guide'))) el.remove();
  };

  // トレイからのドラッグは盤の外で始まるので、window で受ける
  const down = new Set<number>();
  let finger: { id: number; x: number; y: number } | null = null;
  const lose = (): void => {
    finger = null;
    clear();
  };
  const onDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    if (e.isPrimary) down.clear(); // 離したことが届かなかった指が残っていても、ここで捨てる
    down.add(e.pointerId);
    if (down.size === 1) finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    else lose(); // 2 本目の指が触れたら、全部離すまで出さない
  };
  const onMove = (e: PointerEvent): void => {
    if (finger && e.pointerId === finger.id) finger = { id: finger.id, x: e.clientX, y: e.clientY };
  };
  const onEnd = (e: PointerEvent): void => {
    down.delete(e.pointerId);
    if (finger?.id === e.pointerId) lose();
  };

  // 盤の操作(gesture)より先に指の位置を覚えるので、capture で受ける
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onEnd, true);
  window.addEventListener('pointercancel', onEnd, true);

  return {
    draw(drag, state) {
      const target = finger ? aidTarget(drag, state) : null;
      if (!finger || !target) {
        loupe.hide();
        return;
      }
      svg.append(...guideShapes(target.cols, target.rows, boardBounds(state.stage.board.cols, state.stage.board.rows)));
      loupe.show(finger, target.box);
    },
    destroy() {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onEnd, true);
      window.removeEventListener('pointercancel', onEnd, true);
      loupe.destroy();
    },
  };
}
