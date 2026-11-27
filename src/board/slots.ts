import { bodyPositions } from './model';
import type { BoardState } from './model';
import type { SlotDef } from '../stages/types';

/** その置き場所に、同じ種類の部品が置いてあるか。同じ x・y・rot か、本体の点が重なる位置。 */
export function slotFilled(slot: SlotDef, board: BoardState): boolean {
  const mine = new Set(bodyPositions(slot).map((p) => `${p.x},${p.y}`));
  return board.parts.some((p) => {
    if (p.type !== slot.type) return false;
    if (p.x === slot.x && p.y === slot.y && p.rot === slot.rot) return true;
    return bodyPositions(p).some((b) => mine.has(`${b.x},${b.y}`));
  });
}

/** まだ埋まっていない置き場所(印を描くもの)。 */
export function openSlots(slots: readonly SlotDef[] | undefined, board: BoardState): SlotDef[] {
  return (slots ?? []).filter((q) => !slotFilled(q, board));
}
