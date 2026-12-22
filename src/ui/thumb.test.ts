import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { getTarget } from '../stages/target';
import { THUMB_H, THUMB_W, thumbArea, thumbBand, thumbPath, thumbRange, thumbY } from './thumb';

/** path の文字列から点を取り出す。 */
function points(d: string): [number, number][] {
  return d.split(' ').map((p) => {
    const [x, y] = p.slice(1).split(',').map(Number);
    return [x, y];
  });
}

describe('thumbRange', () => {
  it('0 と波形を含み、上に少し余白を足す', () => {
    const r = thumbRange([Float64Array.from([2, 5, 9])]);
    expect(r.lo).toBe(0);
    expect(r.hi).toBeGreaterThan(9);
    expect(r.hi).toBeLessThan(10);
  });
  it('負の値があれば下にも広げる', () => {
    const r = thumbRange([Float64Array.from([-3, 4])]);
    expect(r.lo).toBeLessThan(-3);
    expect(r.hi).toBeGreaterThan(4);
  });
  it('2 本の線をどちらも含む', () => {
    const r = thumbRange([Float64Array.from([1, 2]), Float64Array.from([6, 7])]);
    expect(r.lo).toBe(0);
    expect(r.hi).toBeGreaterThan(7);
  });
  it('すべて 0 でも幅 0 にしない', () => {
    const r = thumbRange([Float64Array.from([0, 0, 0])]);
    expect(r.hi - r.lo).toBeGreaterThan(0);
  });
});

describe('thumbY / thumbPath', () => {
  const range = { lo: 0, hi: 10 };
  it('lo は下端の余白の上、hi は上端の余白の下', () => {
    expect(thumbY(0, range)).toBeCloseTo(THUMB_H - 8);
    expect(thumbY(10, range)).toBeCloseTo(8);
  });
  it('点を横に等間隔に並べ、M で始まり L でつなぐ', () => {
    const d = thumbPath([0, 5, 10], range);
    expect(d.startsWith('M')).toBe(true);
    expect(d.split(' ').slice(1).every((p) => p.startsWith('L'))).toBe(true);
    const pts = points(d);
    expect(pts).toHaveLength(3);
    expect(pts[0][0]).toBeCloseTo(8);
    expect(pts[1][0]).toBeCloseTo(THUMB_W / 2);
    expect(pts[2][0]).toBeCloseTo(THUMB_W - 8);
    expect(pts[1][1]).toBeCloseTo(THUMB_H / 2);
  });
  it('空の点列は空文字', () => {
    expect(thumbPath([], range)).toBe('');
  });
});

describe('thumbArea: クリア済みの塗り', () => {
  it('線のあと 0 の高さを右端から左端へたどって閉じる', () => {
    const range = { lo: 0, hi: 10 };
    const d = thumbArea([5, 10], range);
    expect(d.startsWith(thumbPath([5, 10], range))).toBe(true);
    const tail = points(d.replace(' Z', '')).slice(2);
    expect(tail.map((p) => p[0])).toEqual([THUMB_W - 8, 8]);
    for (const p of tail) expect(p[1]).toBeCloseTo(thumbY(0, range));
  });
  it('空の点列は空文字', () => {
    expect(thumbArea([], { lo: 0, hi: 1 })).toBe('');
  });
});

describe('面の目標波形の形', () => {
  const ys = (id: number, probe = 0): number[] => {
    const t = getTarget(getStage(id));
    return points(thumbPath(t.samples[probe], thumbRange(t.samples))).map((p) => p[1]);
  };
  it('面 1 は水平線', () => {
    const y = ys(1);
    expect(Math.max(...y) - Math.min(...y)).toBeLessThan(0.5);
  });
  it('面 6 は立ち上がる(右端が左端より上)', () => {
    const y = ys(6);
    expect(y[y.length - 1]).toBeLessThan(y[0] - 20);
  });
  it('面 4 は線が 2 本', () => {
    expect(getTarget(getStage(4)).samples).toHaveLength(2);
  });
});

describe('thumbBand: envelope の面の帯(T220)', () => {
  it('上の線を左から右へ、下の線を右から左へたどって閉じる', () => {
    const range = { lo: -1, hi: 1 };
    const d = thumbBand([1, 1, 1], [-1, -1, -1], range);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith(' Z')).toBe(true);
    expect(d.match(/L/g)).toHaveLength(5);
    const pts = d.replace(' Z', '').split(' ').map((p) => Number(p.slice(1).split(',')[0]));
    expect(pts.slice(0, 3)).toEqual([...pts.slice(0, 3)].sort((a, b) => a - b));
    expect(pts.slice(3)).toEqual([...pts.slice(3)].sort((a, b) => b - a));
  });
  it('86 の目標は 200 区間の包絡線で、上は正・下は負', () => {
    const env = getTarget(getStage(86)).envelope?.[0];
    expect(env?.hi.length).toBe(200);
    expect(Math.max(...(env?.hi ?? []))).toBeGreaterThan(2);
    expect(Math.min(...(env?.lo ?? []))).toBeLessThan(-2);
  });
});
