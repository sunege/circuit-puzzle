import { CATALOG } from './catalog';
import type { GridPoint, PlacedPart, Rot } from './model';

// 部品の端子・本体の位置(model.ts から分けた。markers.ts が model.ts を読まずに使えるように。T87)。

export function rotateOffset(dx: number, dy: number, rot: Rot): [number, number] {
  let x = dx;
  let y = dy;
  for (let i = 0; i < rot / 90; i++) [x, y] = [-y, x];
  return [x || 0, y || 0]; // -0 を 0 にそろえる
}

export function terminalPositions(
  part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>,
): { name: string; x: number; y: number }[] {
  return CATALOG[part.type].terminals.map((t) => {
    const [dx, dy] = rotateOffset(t.dx, t.dy, part.rot);
    return { name: t.name, x: part.x + dx, y: part.y + dy };
  });
}

/** 部品の本体が占める格子点(端子は含まない)。 */
export function bodyPositions(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>): GridPoint[] {
  return CATALOG[part.type].body.map((b) => {
    const [dx, dy] = rotateOffset(b.dx, b.dy, part.rot);
    return { x: part.x + dx, y: part.y + dy };
  });
}
