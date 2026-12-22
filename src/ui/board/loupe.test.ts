import { describe, expect, it } from 'vitest';
import type { PartType, Rot } from '../../board/model';
import { partBox } from './geometry';
import { LOUPE_H, LOUPE_W, loupeScale, placeLoupe } from './loupe';

const W = 375;

describe('placeLoupe', () => {
  it('指が離れていれば、上端で指の真上', () => {
    expect(placeLoupe(190, 400, W)).toEqual({ x: 190 - LOUPE_W / 2, y: 4 });
  });

  it('指の先が窓の下端から 36 px より近ければ、指と反対側の端', () => {
    const limit = 4 + LOUPE_H + 36;
    expect(placeLoupe(100, limit, W).x).toBe(100 - LOUPE_W / 2);
    expect(placeLoupe(100, limit - 1, W).x).toBe(W - LOUPE_W - 4);
    expect(placeLoupe(300, limit - 1, W).x).toBe(4);
  });

  it('画面の外に出ない', () => {
    for (const x of [-20, 0, 40, 190, 340, 400]) {
      for (const y of [0, 60, 200, 660]) {
        const p = placeLoupe(x, y, W);
        expect(p.x).toBeGreaterThanOrEqual(4);
        expect(p.x + LOUPE_W).toBeLessThanOrEqual(W - 4);
        expect(p.y).toBe(4);
      }
    }
  });

  it('上の安全域の分だけ下がり、近さもそこから測る', () => {
    expect(placeLoupe(100, 4 + LOUPE_H + 36, W, 47)).toEqual({ x: W - LOUPE_W - 4, y: 51 });
  });
});

describe('loupeScale', () => {
  it('点は上限の 1.4', () => {
    expect(loupeScale({ x: 0, y: 0, w: 0, h: 0 })).toBeCloseTo(1.4);
  });

  it('どの形・向きの部品の枠も、窓に入る', () => {
    const types: PartType[] = ['resistor', 'pot', 'npn', 'spdt', 'opamp', 'transformer'];
    for (const type of types) {
      for (const rot of [0, 90, 180, 270] as Rot[]) {
        const box = partBox({ type, x: 3, y: 3, rot });
        const scale = loupeScale(box);
        expect(box.w * scale).toBeLessThanOrEqual(LOUPE_W);
        expect(box.h * scale).toBeLessThanOrEqual(LOUPE_H);
        expect(scale).toBeLessThanOrEqual(1.4);
      }
    }
  });
});
