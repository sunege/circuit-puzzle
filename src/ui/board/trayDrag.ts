import { parseItemKey } from '../../board/items';
import { placeCheck, snapPlacement } from '../placement';
import type { TraySink } from '../tray';
import type { InteractionCtx } from './context';
import type { Selection } from './selection';

/** gesture.ts から渡す座標まわり。 */
export interface TrayDragDeps {
  toWorld(clientX: number, clientY: number): { x: number; y: number };
  insideSvg(clientX: number, clientY: number): boolean;
  /** 盤面に触れている指の数(2 本以上ならドラッグをやめる)。 */
  fingers(): number;
}

/** トレイからのドラッグ: 動かしている間は置く位置の影、離したら盤面の中なら置く(gesture.ts から分けた。T88)。 */
export function createTrayDrag(ctx: InteractionCtx, selection: Selection, deps: TrayDragDeps): TraySink['trayDrag'] {
  const { stage, store } = ctx.opts;
  return (key, phase, clientX, clientY) => {
    if (phase === 'cancel' || deps.fingers() > 1) {
      ctx.ghost = null;
      ctx.render();
      return;
    }
    if (ctx.selected !== null || ctx.selectedWire !== null) {
      // トレイからのドラッグを始めたら、部品・配線の選択は外す
      ctx.selected = null;
      ctx.selectedWire = null;
    }
    ctx.multi = null;
    const inside = deps.insideSvg(clientX, clientY);
    const w = deps.toWorld(clientX, clientY);
    const at = snapPlacement(w.x, w.y);
    if (phase === 'move') {
      const type = parseItemKey(key)?.type;
      ctx.ghost =
        inside && type ? { type, x: at.x, y: at.y, rot: 0, valid: placeCheck(ctx.present(), stage, key, at.x, at.y, store.getState().save).ok } : null;
    } else {
      ctx.ghost = null;
      if (inside) selection.place(key, at.x, at.y);
    }
    ctx.render();
  };
}
