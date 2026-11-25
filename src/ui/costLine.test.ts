import { describe, expect, it } from 'vitest';
import { costText } from './costLine';

describe('costText', () => {
  it('「いまのコスト N / 想定解 M コイン」。想定解以下なら ok', () => {
    expect(costText(10, 10)).toEqual({ text: 'いまのコスト 10 / 想定解 10 コイン', ok: true });
    expect(costText(25, 15)).toEqual({ text: 'いまのコスト 25 / 想定解 15 コイン', ok: false });
    expect(costText(0, 15).ok).toBe(true);
  });
});
