import { movableFixedPartIds } from '../../stages/fixtures';
import { hitPart } from '../placement';
import type { InteractionCtx } from './context';

/** 動かせない固定部品の本体のタップ(world は盤の座標)なら `onFixedPartTap` を呼んで true を返す。選択はしない(動かせるものは選ぶ。T88)。 */
export function tapFixedPart(ctx: InteractionCtx, world: { x: number; y: number }, scale: number): boolean {
  const id = hitPart(ctx.present(), world.x, world.y, scale, true);
  const part = id ? ctx.present().parts.find((p) => p.id === id) : undefined;
  if (!part?.fixed || movableFixedPartIds(ctx.opts.stage).has(part.id)) return false;
  ctx.opts.onFixedPartTap?.(part.type);
  return true;
}
