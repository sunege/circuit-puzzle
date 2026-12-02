import { describe, expect, it } from 'vitest';
import { railTextBox } from './learnLabelFit';

describe('railTextBox(「GND」の文字の箱)', () => {
  it('x が中心・y が基線で、font に比例する', () => {
    const b = railTextBox(-16, 472, 20);
    expect((b.x0 + b.x1) / 2).toBeCloseTo(-16);
    expect(b.x1 - b.x0).toBeCloseTo(40);
    expect(b.y0).toBeLessThan(472);
    expect(b.y1).toBeGreaterThan(472);
    const big = railTextBox(-16, 472, 40);
    expect(big.x1 - big.x0).toBeCloseTo(80);
  });
});
