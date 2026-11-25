// ポップアップの位置(T39)。純粋な計算。DOM には触れない。

/** 表示領域(`.board-area`)の中の長方形(px)。 */
export interface AreaRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PopoverSide = 'above' | 'below' | 'fill';

export interface PopoverSpot {
  x: number;
  y: number;
  /** 幅(表示領域より広ければ縮める)。 */
  w: number;
  /** 高さの上限。入りきらない(`fill`)ときだけ数値で、中身をスクロールさせる。 */
  maxH: number | null;
  side: PopoverSide;
}

/** ポップアップとアンカーの間(px)。 */
export const POPOVER_GAP = 8;
/** ポップアップと表示領域の端の間(px)。 */
export const POPOVER_PAD = 4;

/**
 * ポップアップの左上・幅・高さの上限を決める。
 * - アンカーの上か下に、中央をそろえて出す。prefer の側を先に試し、入らなければ反対側。
 * - 左右にはみ出すなら内側へずらす。幅が表示領域より広ければ縮める。
 * - どちらにも入らない・アンカーがない(表示領域の外)ときは、表示領域の上端から下端まで広げる(`fill`)。
 */
export function placePopover(
  anchor: AreaRect | null,
  size: { w: number; h: number },
  area: { w: number; h: number },
  prefer: 'above' | 'below' = 'below',
): PopoverSpot {
  const pad = POPOVER_PAD;
  const gap = POPOVER_GAP;
  const w = Math.max(0, Math.min(size.w, area.w - 2 * pad));
  const clampX = (x: number): number => Math.min(Math.max(pad, area.w - pad - w), Math.max(pad, x));
  const visible =
    anchor !== null && anchor.x + anchor.w >= 0 && anchor.x <= area.w && anchor.y + anchor.h >= 0 && anchor.y <= area.h;
  if (anchor && visible) {
    const x = clampX(anchor.x + anchor.w / 2 - w / 2);
    const sides: ('above' | 'below')[] = prefer === 'above' ? ['above', 'below'] : ['below', 'above'];
    for (const side of sides) {
      const y = side === 'above' ? anchor.y - gap - size.h : anchor.y + anchor.h + gap;
      if (y >= pad && y + size.h <= area.h - pad) return { x, y, w, maxH: null, side };
    }
  }
  const cx = anchor && visible ? anchor.x + anchor.w / 2 : area.w / 2;
  return { x: clampX(cx - w / 2), y: pad, w, maxH: Math.max(0, area.h - 2 * pad), side: 'fill' };
}
