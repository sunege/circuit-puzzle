import { describe, expect, it } from 'vitest';
import { partBox } from './geometry';
import { partAvoidRects, placeToolbar, TOOLBAR_GAP, TOOLBAR_PAD, wireAnchor, worldRectToScreen } from './toolbarPlace';

const area = { w: 375, h: 400 };
const size = { w: 150, h: 50 };

describe('partBox', () => {
  it('回していない抵抗は本体と端子を囲む', () => {
    const b = partBox({ type: 'resistor', x: 2, y: 3, rot: 0 });
    expect(b).toEqual({ x: 80 - 12, y: 120 - 26, w: 104, h: 52 });
  });

  it('90° 回すと縦長になる', () => {
    const b = partBox({ type: 'resistor', x: 2, y: 3, rot: 90 });
    expect(b.w).toBeCloseTo(52);
    expect(b.h).toBeCloseTo(104);
    expect(b.x).toBeCloseTo(80 - 26);
    expect(b.y).toBeCloseTo(120 - 12);
  });
});

describe('worldRectToScreen', () => {
  it('表示の左上と拡大率で画面 px にする', () => {
    const r = worldRectToScreen({ x: 100, y: 50, w: 40, h: 20 }, { scale: 2, x: 80, y: 40 }, { x: 5, y: 0 });
    expect(r).toEqual({ x: 45, y: 20, w: 80, h: 40 });
  });
});

describe('wireAnchor', () => {
  it('線分の中点', () => {
    const a = wireAnchor({ id: 'w1', from: { x: 1, y: 2 }, to: { x: 5, y: 2 } });
    expect(a).toEqual({ x: 120, y: 80, w: 0, h: 0 });
  });
});

describe('placeToolbar', () => {
  it('部品の上に中央をそろえて出す', () => {
    const anchor = { x: 100, y: 200, w: 100, h: 50 };
    const spot = placeToolbar(anchor, size, area);
    expect(spot).toEqual({ x: 150 - 75, y: 200 - TOOLBAR_GAP - 50, side: 'above' });
  });

  it('上に入らなければ下に出す', () => {
    const anchor = { x: 100, y: 20, w: 100, h: 50 };
    const spot = placeToolbar(anchor, size, area);
    expect(spot?.side).toBe('below');
    expect(spot?.y).toBe(70 + TOOLBAR_GAP);
  });

  it('左右にはみ出すなら内側へずらす', () => {
    expect(placeToolbar({ x: 0, y: 200, w: 40, h: 40 }, size, area)?.x).toBe(TOOLBAR_PAD);
    expect(placeToolbar({ x: 360, y: 200, w: 40, h: 40 }, size, area)?.x).toBe(375 - TOOLBAR_PAD - 150);
  });

  it('避ける長方形に重なるなら横へずらす', () => {
    const corner = { x: 250, y: 330, w: 120, h: 60 };
    const anchor = { x: 260, y: 300, w: 60, h: 20 }; // 上は入るが、下端すれすれの部品
    const spot = placeToolbar({ ...anchor, y: 390 - 8 }, size, area, [corner]);
    expect(spot).not.toBeNull();
    const r = { x: spot!.x, y: spot!.y, w: size.w, h: size.h };
    const overlap = r.x < corner.x + corner.w && corner.x < r.x + r.w && r.y < corner.y + corner.h && corner.y < r.y + r.h;
    expect(overlap).toBe(false);
  });

  it('上端のバナーに重なるなら下に出す', () => {
    const banner = { x: 0, y: 0, w: 375, h: 40 };
    const spot = placeToolbar({ x: 100, y: 80, w: 100, h: 50 }, size, area, [banner]);
    expect(spot?.side).toBe('below');
  });

  it('基準が表示領域の外なら出さない', () => {
    expect(placeToolbar({ x: -200, y: 100, w: 100, h: 50 }, size, area)).toBeNull();
    expect(placeToolbar({ x: 100, y: 500, w: 100, h: 50 }, size, area)).toBeNull();
  });
});

describe('placeToolbar と近くのタグ・端子', () => {
  it('上のタグを避けて下に出す', () => {
    const anchor = { x: 100, y: 200, w: 104, h: 52 };
    const tag = { x: 110, y: 130, w: 40, h: 20 }; // ツールバーが上に出る位置(y 142〜192)に重なる
    const spot = placeToolbar(anchor, size, area, [tag]);
    expect(spot).not.toBeNull();
    const r = { x: spot?.x ?? 0, y: spot?.y ?? 0, w: size.w, h: size.h };
    const hit = r.x < tag.x + tag.w && tag.x < r.x + r.w && r.y < tag.y + tag.h && tag.y < r.y + r.h;
    expect(hit).toBe(false);
  });

  it('上下とも避けられないときは部品の左右に出す', () => {
    const anchor = { x: 150, y: 200, w: 60, h: 40 };
    const above = { x: 100, y: 130, w: 200, h: 60 };
    const below = { x: 100, y: 250, w: 200, h: 60 };
    const spot = placeToolbar(anchor, { w: 100, h: 50 }, area, [above, below]);
    expect(spot).not.toBeNull();
    expect((spot?.x ?? 0) + 100 <= anchor.x || (spot?.x ?? 0) >= anchor.x + anchor.w).toBe(true);
    expect(spot?.y).toBeCloseTo(anchor.y + anchor.h / 2 - 25);
  });
});

describe('partAvoidRects', () => {
  const view = { scale: 1, x: 0, y: 0 };
  it('近いタグと端子の点を返し、遠いタグは返さない', () => {
    const part = { type: 'resistor' as const, x: 3, y: 3, rot: 0 as const };
    const near = { label: 'OUT', x: 3, y: 5 };
    const far = { label: 'IN', x: 11, y: 11 };
    const rects = partAvoidRects(part, [near, far], view);
    expect(rects).toHaveLength(3); // タグ 1 + 端子 2
    expect(rects.filter((r) => r.w === 24)).toHaveLength(2);
  });
});
