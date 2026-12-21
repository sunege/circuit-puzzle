import { describe, expect, it } from 'vitest';
import { boltPath, sparksBetween } from './sparkLayer';

describe('sparksBetween', () => {
  it('火花の時刻を通ったときだけ true', () => {
    expect(sparksBetween([1], 0, 0.9)).toBe(false);
    expect(sparksBetween([1], 0.9, 1)).toBe(true);
    expect(sparksBetween([1], 1, 1.1)).toBe(false);
    expect(sparksBetween([0], -1, 0)).toBe(true);
  });
  it('時刻が戻るときは出さない', () => {
    expect(sparksBetween([1], 2, 0)).toBe(false);
  });
});

describe('boltPath', () => {
  it('両端はすき間の端に合い、seed で形が変わる', () => {
    expect(boltPath(40, 1)).toMatch(/^M -20\.0 0 L .* L 20\.0 0$/);
    expect(boltPath(40, 1)).not.toBe(boltPath(40, 2));
  });
});
