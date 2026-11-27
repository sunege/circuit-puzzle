import { openSlots } from '../../board/slots';
import type { BoardState } from '../../board/model';
import type { SlotDef } from '../../stages/types';
import { CELL, selectionFrame } from './geometry';
import { symbolShapes } from './symbols';
import { s } from './svg';

/**
 * 置き場所の印(T74): まだ埋まっていない場所に、薄い破線の枠と記号を描く(値の文字なし)。
 * 部品・配線より下の層。操作は下の盤へ通す。
 */
export function renderSlots(slots: readonly SlotDef[] | undefined, board: BoardState): SVGElement[] {
  const open = openSlots(slots, board);
  if (open.length === 0) return [];
  const marks = open.map((q) => {
    const f = selectionFrame(q.type);
    return s(
      'g',
      { class: 'slot', transform: `translate(${q.x * CELL} ${q.y * CELL}) rotate(${q.rot})`, 'data-slot': `${q.type}:${q.x},${q.y}` },
      s('rect', { x: f.x, y: f.y, width: f.w, height: f.h, rx: 8, class: 'slot-frame' }),
      ...symbolShapes(q.type, undefined, q.rot),
    );
  });
  return [s('g', { class: 'slot-layer' }, ...marks)];
}
