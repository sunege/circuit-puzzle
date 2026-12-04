import { parseItemKey } from '../../board/items';
import { placeTurned } from '../autoTurn';
import { snapPlacement } from '../placement';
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
      const r = inside && type ? placeTurned(ctx.present(), stage, key, at.x, at.y, store.getState().save) : null;
      const part = r?.ok ? r.board.parts[r.board.parts.length - 1] : null; // 回して置ける向きなら、その向きの影
      ctx.ghost = inside && type && r ? { type, x: part?.x ?? at.x, y: part?.y ?? at.y, rot: part?.rot ?? 0, valid: r.ok } : null;
    } else {
      ctx.ghost = null;
      if (inside) selection.place(key, at.x, at.y);
    }
    ctx.render();
  };
}
