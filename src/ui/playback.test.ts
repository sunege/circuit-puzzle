import { describe, expect, it } from 'vitest';
import { advance, formatPlayTime, nextSpeed, playLengthS, seekClamp, stepSize } from './playback';

describe('playLengthS', () => {
  it('短い面は ×1 で 2 秒、長い面は観測時間のまま、×2 で半分', () => {
    expect(playLengthS(0.3, 1)).toBeCloseTo(2);
    expect(playLengthS(5, 1)).toBeCloseTo(5);
    expect(playLengthS(5, 2)).toBeCloseTo(2.5);
    expect(playLengthS(0.3, 2)).toBeCloseTo(1);
    expect(playLengthS(1, 0.5)).toBeCloseTo(4);
  });
});

describe('advance', () => {
  it('画面の長さに比例して進む', () => {
    // 0.3 秒の面を ×1 で流すと 2 秒かかる → 1 秒で 0.15
    expect(advance(0, 1000, 0.3, 1)).toBeCloseTo(0.15);
    expect(advance(1, 500, 5, 1)).toBeCloseTo(1.5);
    expect(advance(1, 500, 5, 2)).toBeCloseTo(2);
  });
  it('durationS で止まる', () => {
    expect(advance(4.9, 1000, 5, 1)).toBe(5);
    expect(advance(5, 16, 5, 2)).toBe(5);
  });
});

describe('stepSize / seekClamp', () => {
  it('観測時間の 1/200、大きい段は 1/20', () => {
    expect(stepSize(5)).toBeCloseTo(0.025);
    expect(stepSize(5, true)).toBeCloseTo(0.25);
    expect(stepSize(0.2)).toBeCloseTo(0.001);
  });
  it('0〜durationS に収める', () => {
    expect(seekClamp(-1, 5)).toBe(0);
    expect(seekClamp(7, 5)).toBe(5);
    expect(seekClamp(2.5, 5)).toBe(2.5);
    expect(seekClamp(Number.NaN, 5)).toBe(0);
  });
});

describe('nextSpeed / formatPlayTime', () => {
  it('×0.5 → ×1 → ×2 → ×0.5', () => {
    expect(nextSpeed(0.5)).toBe(1);
    expect(nextSpeed(1)).toBe(2);
    expect(nextSpeed(2)).toBe(0.5);
  });
  it('1 秒未満の面は 3 桁', () => {
    expect(formatPlayTime(2.3141, 5)).toBe('2.31 s');
    expect(formatPlayTime(0.025, 0.2)).toBe('0.025 s');
  });
});
