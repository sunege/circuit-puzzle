import { describe, expect, it } from 'vitest';
import { POPOVER_GAP, POPOVER_PAD, placeOver, placePopover } from './popoverPlace';

const area = { w: 375, h: 400 };

describe('placePopover', () => {
  it('prefer の側に入ればそこに出す', () => {
    const anchor = { x: 150, y: 200, w: 80, h: 40 };
    const below = placePopover(anchor, { w: 200, h: 100 }, area, 'below');
    expect(below).toEqual({ x: 90, y: 240 + POPOVER_GAP, w: 200, maxH: null, side: 'below' });
    const above = placePopover(anchor, { w: 200, h: 100 }, area, 'above');
    expect(above.side).toBe('above');
    expect(above.y).toBe(200 - POPOVER_GAP - 100);
  });

  it('prefer の側に入らなければ反対側', () => {
    const anchor = { x: 150, y: 40, w: 80, h: 40 };
    const spot = placePopover(anchor, { w: 200, h: 100 }, area, 'above');
    expect(spot.side).toBe('below');
  });

  it('左右にはみ出すなら内側へずらす', () => {
    expect(placePopover({ x: 0, y: 200, w: 20, h: 20 }, { w: 200, h: 50 }, area).x).toBe(POPOVER_PAD);
    const right = placePopover({ x: 360, y: 200, w: 20, h: 20 }, { w: 200, h: 50 }, area);
    expect(right.x + right.w).toBe(area.w - POPOVER_PAD);
  });

  it('幅が表示領域より広ければ縮める', () => {
    const spot = placePopover({ x: 100, y: 200, w: 20, h: 20 }, { w: 500, h: 50 }, area);
    expect(spot.w).toBe(area.w - 2 * POPOVER_PAD);
    expect(spot.x).toBe(POPOVER_PAD);
  });

  it('上下どちらにも入らなければ表示領域いっぱいに広げる', () => {
    const spot = placePopover({ x: 150, y: 180, w: 80, h: 40 }, { w: 300, h: 360 }, area);
    expect(spot.side).toBe('fill');
    expect(spot.y).toBe(POPOVER_PAD);
    expect(spot.maxH).toBe(area.h - 2 * POPOVER_PAD);
  });

  it('アンカーがない・表示領域の外なら広げて中央に出す', () => {
    const none = placePopover(null, { w: 200, h: 50 }, area);
    expect(none.side).toBe('fill');
    expect(none.x).toBeCloseTo((area.w - 200) / 2);
    expect(placePopover({ x: 500, y: 100, w: 20, h: 20 }, { w: 200, h: 50 }, area).side).toBe('fill');
  });
});

describe('placeOver', () => {
  const bar = { x: 40, y: 100, w: 300, h: 54 };
  it('上端を over にそろえ、中央をそろえて下へ広げる', () => {
    expect(placeOver(bar, { w: 200, h: 250 }, area)).toEqual({ x: 90, y: 100, w: 200, maxH: null, side: 'over' });
  });

  it('下に入りきらなければ、入るまで上へずらす', () => {
    const spot = placeOver({ ...bar, y: 300 }, { w: 200, h: 250 }, area);
    expect(spot.y).toBe(area.h - POPOVER_PAD - 250);
    expect(spot.side).toBe('over');
  });

  it('左右と幅は表示領域の内側にする', () => {
    const spot = placeOver({ ...bar, x: -100 }, { w: 500, h: 100 }, area);
    expect(spot.x).toBe(POPOVER_PAD);
    expect(spot.w).toBe(area.w - 2 * POPOVER_PAD);
  });

  it('表示領域より高ければ上端から下端まで広げる', () => {
    const spot = placeOver(bar, { w: 200, h: 500 }, area);
    expect(spot).toMatchObject({ y: POPOVER_PAD, maxH: area.h - 2 * POPOVER_PAD, side: 'fill' });
  });
});
