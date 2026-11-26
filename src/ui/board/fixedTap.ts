import { hitPart } from '../placement';
import type { InteractionCtx } from './context';

/** 固定部品の本体のタップ(world は盤の座標)なら `onFixedPartTap` を呼んで true を返す。選択はしない。 */
export function tapFixedPart(ctx: InteractionCtx, world: { x: number; y: number }, scale: number): boolean {
  const id = hitPart(ctx.present(), world.x, world.y, scale, true);
  const part = id ? ctx.present().parts.find((p) => p.id === id) : undefined;
  if (!part?.fixed) return false;
  ctx.opts.onFixedPartTap?.(part.type);
  return true;
}
