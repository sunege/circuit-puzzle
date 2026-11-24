import { describe, expect, it } from 'vitest';
import { boardBounds } from './geometry';
import { MAX_SCALE, MIN_SCALE, clampView, fitView, panBy, zoomAt } from './viewState';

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

  it('縮小の下限を超えない', () => {
    expect(fitView(bounds, { w: 10, h: 10 }).scale).toBe(MIN_SCALE);
  });
});

describe('zoomAt', () => {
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
