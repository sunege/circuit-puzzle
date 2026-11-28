import { movableFixedPartIds } from '../../stages/fixtures';
import { hitPart } from '../placement';
import type { InteractionCtx } from './context';
import { selectableForRepair } from './repair';

/**
 * 動かせない固定部品の本体のタップ(world は盤の座標)なら true を返す。選択はしない(動かせるものは選ぶ。T88)。
 * ふつうは `onFixedPartTap`(部品カード)を呼ぶ。故障の面で交換できる部品は選んで、ツールバー(新品に交換・説明)を出す(T104)。
 */
export function tapFixedPart(ctx: InteractionCtx, world: { x: number; y: number }, scale: number): boolean {
  const id = hitPart(ctx.present(), world.x, world.y, scale, true);
  const part = id ? ctx.present().parts.find((p) => p.id === id) : undefined;
  if (!part?.fixed || movableFixedPartIds(ctx.opts.stage).has(part.id)) return false;
  if (selectableForRepair(ctx, part)) {
    ctx.selected = part.id;
    ctx.selectedWire = null;
    ctx.selectedMarker = null;
    ctx.multi = null;
    return true;
  }
  ctx.opts.onFixedPartTap?.(part.type);
  return true;
}
