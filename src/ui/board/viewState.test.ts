import { describe, expect, it } from 'vitest';
import { boardBounds } from './geometry';
import { AUTO_PAN_EDGE_PX, AUTO_PAN_STEP_PX, FIT_MIN_SCALE, MAX_SCALE, MIN_SCALE, autoPanDelta, clampScale, clampView, fitView, panBy, zoomAt } from './viewState';

const bounds = boardBounds(7, 9);

describe('fitView', () => {
  it('7×9 の盤面を 375×340 に収める', () => {
    const size = { w: 375, h: 340 };
    const v = fitView(bounds, size);
    const vw = size.w / v.scale;
    const vh = size.h / v.scale;
    expect(v.x).toBeLessThanOrEqual(bounds.x + 1e-9);
    expect(v.y).toBeLessThanOrEqual(bounds.y + 1e-9);
    expect(v.x + vw).toBeGreaterThanOrEqual(bounds.x + bounds.w - 1e-9);
    expect(v.y + vh).toBeGreaterThanOrEqual(bounds.y + bounds.h - 1e-9);
  });

  it('下端の余白を避けて収める', () => {
    const size = { w: 375, h: 340 };
    const bottom = 60;
    const v = fitView(bounds, size, { bottom });
    const vw = size.w / v.scale;
    expect(v.x).toBeLessThanOrEqual(bounds.x + 1e-9);
    expect(v.x + vw).toBeGreaterThanOrEqual(bounds.x + bounds.w - 1e-9);
    expect(v.y).toBeLessThanOrEqual(bounds.y + 1e-9);
    // 盤の下端が、表示領域の下端から bottom px より上に来る
    const boardBottomPx = (bounds.y + bounds.h - v.y) * v.scale;
    expect(boardBottomPx).toBeLessThanOrEqual(size.h - bottom + 1e-6);
  });

  it('余白が大きすぎても半分は使う', () => {
    const size = { w: 375, h: 340 };
    const v = fitView(boardBounds(3, 3), size, { bottom: 1000 });
    expect(v.scale).toBeCloseTo(clampScale(Math.min(375 / boardBounds(3, 3).w, 170 / boardBounds(3, 3).h)));
  });

  it('回路に合わせる縮小の下限を超えない', () => {
    expect(fitView(bounds, { w: 10, h: 10 }).scale).toBe(FIT_MIN_SCALE);
  });

  it('広い回路は 0.5 未満まで縮めて、ツールバーの高さを空けた範囲に外枠が収まる(T179)', () => {
    const wide = { x: -29, y: 28, w: 850, h: 520 };
    const size = { w: 375, h: 300 };
    const v = fitView(wide, size, { bottom: 44 });
    expect(v.scale).toBeLessThan(MIN_SCALE);
    expect(v.x).toBeLessThanOrEqual(wide.x + 1e-9);
    expect(v.x + size.w / v.scale).toBeGreaterThanOrEqual(wide.x + wide.w - 1e-9);
    expect(v.y).toBeLessThanOrEqual(wide.y + 1e-9);
    expect((wide.y + wide.h - v.y) * v.scale).toBeLessThanOrEqual(size.h - 44 + 1e-6);
  });
});

describe('zoomAt', () => {
  it('回路に合わせて 0.5 未満のとき、縮小してもそれより小さくなるだけで、拡大に戻らない(T179)', () => {
    expect(zoomAt({ scale: 0.4, x: 0, y: 0 }, 0.8, { x: 0, y: 0 }).scale).toBeCloseTo(0.4);
    expect(zoomAt({ scale: 0.4, x: 0, y: 0 }, 1.25, { x: 0, y: 0 }).scale).toBeCloseTo(0.5);
  });

  it('アンカーの下のワールド座標が動かない', () => {
    const v = { scale: 1.2, x: -20, y: 10 };
    const anchor = { x: 150, y: 90 };
    const z = zoomAt(v, 1.5, anchor);
    expect(z.scale).toBeCloseTo(1.8);
    expect(z.x + anchor.x / z.scale).toBeCloseTo(v.x + anchor.x / v.scale);
    expect(z.y + anchor.y / z.scale).toBeCloseTo(v.y + anchor.y / v.scale);
  });

  it('0.5〜3 倍に収まる', () => {
    const v = { scale: 1, x: 0, y: 0 };
    expect(zoomAt(v, 100, { x: 0, y: 0 }).scale).toBe(MAX_SCALE);
    expect(zoomAt(v, 0.001, { x: 0, y: 0 }).scale).toBe(MIN_SCALE);
  });
});

describe('panBy / clampView', () => {
  it('右へ 40 px ドラッグすると表示範囲は左へ 40/scale 動く', () => {
    const p = panBy({ scale: 2, x: 0, y: 0 }, 40, -20);
    expect(p.x).toBeCloseTo(-20);
    expect(p.y).toBeCloseTo(10);
  });

  it('盤面が完全に外へ出る位置には動かせない', () => {
    const size = { w: 375, h: 340 };
    const c = clampView({ scale: 1, x: 5000, y: -5000 }, bounds, size);
    expect(c.x).toBeLessThan(bounds.x + bounds.w);
    expect(c.y + size.h).toBeGreaterThan(bounds.y);
  });

  it('範囲内ならそのまま(同じ参照)', () => {
    const size = { w: 375, h: 340 };
    const v = fitView(bounds, size);
    expect(clampView(v, bounds, size)).toBe(v);
  });
});

describe('autoPanDelta', () => {
  const size = { w: 375, h: 340 };

  it('端から離れていれば動かさない', () => {
    expect(autoPanDelta({ x: 187, y: 170 }, size)).toEqual({ dx: 0, dy: 0 });
    expect(autoPanDelta({ x: AUTO_PAN_EDGE_PX, y: size.h - AUTO_PAN_EDGE_PX }, size)).toEqual({ dx: 0, dy: 0 });
  });

  it('右の端 32 px 以内では表示が右へ動く(内容は左へ)', () => {
    const d = autoPanDelta({ x: 360, y: 170 }, size);
    expect(d).toEqual({ dx: -AUTO_PAN_STEP_PX, dy: 0 });
    const next = panBy({ scale: 1, x: 0, y: 0 }, d.dx, d.dy);
    expect(next.x).toBeCloseTo(AUTO_PAN_STEP_PX);
  });

  it('左・上・下、領域の外でも同じ向き', () => {
    expect(autoPanDelta({ x: 10, y: 170 }, size).dx).toBe(AUTO_PAN_STEP_PX);
    expect(autoPanDelta({ x: 187, y: 5 }, size).dy).toBe(AUTO_PAN_STEP_PX);
    expect(autoPanDelta({ x: 187, y: 400 }, size).dy).toBe(-AUTO_PAN_STEP_PX);
    expect(autoPanDelta({ x: 500, y: -50 }, size)).toEqual({ dx: -AUTO_PAN_STEP_PX, dy: AUTO_PAN_STEP_PX });
  });
});
