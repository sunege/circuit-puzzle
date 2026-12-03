import { describe, expect, it } from 'vitest';
import { FONT_MAX, PHONE_BOX, PHONE_TWEAK_WAVE_BOX, figureFont, minShrinkFont, settleFont, shownScale } from './learnFigFont';

describe('figureFont(T180)', () => {
  it('広い図でも、スマホ幅で 9 px 以上に見える大きさを返す(FONT_MAX を超えてでも)', () => {
    const wide = { w: 1000, h: 500 };
    const f = figureFont(wide);
    expect(f).toBeGreaterThan(FONT_MAX);
    expect(f * shownScale(wide)).toBeGreaterThanOrEqual(9);
  });
  it('どの大きさの図でも、スマホ幅で 9 px 以上に見える', () => {
    for (let w = 200; w <= 2000; w += 37) {
      for (let h = 200; h <= 1200; h += 53) {
        for (const box of [PHONE_BOX, PHONE_TWEAK_WAVE_BOX]) {
          const view = { w, h };
          expect(figureFont(view, box) * shownScale(view, box), `${w}×${h}`).toBeGreaterThanOrEqual(9);
        }
      }
    }
  });
  it('9 px に足りる図では FONT_MAX を超えない', () => {
    expect(figureFont({ w: 700, h: 500 })).toBe(FONT_MAX);
  });
  it('波形つきの「動かす」カードは高さ 200 px の箱で決める(同じ図でも大きい)', () => {
    const view = { w: 550, h: 508 };
    expect(figureFont(view, PHONE_TWEAK_WAVE_BOX)).toBeGreaterThan(figureFont(view, PHONE_BOX));
    expect(figureFont(view, PHONE_TWEAK_WAVE_BOX) * shownScale(view, PHONE_TWEAK_WAVE_BOX)).toBeGreaterThanOrEqual(9);
  });
  it('minShrinkFont は、縮めた文字もスマホ幅で 9 px 以上に見える大きさ', () => {
    const view = { w: 900, h: 500 };
    expect(minShrinkFont(view) * shownScale(view)).toBeGreaterThanOrEqual(9);
    expect(minShrinkFont(view)).toBeLessThan(figureFont(view));
  });
});

describe('settleFont', () => {
  it('文字を大きくすると範囲が広がる図でも、広がった範囲で 9 px 以上に見える大きさまで大きくする', () => {
    const viewOf = (font: number): { w: number; h: number } => ({ w: 760 + font * 6, h: 420 });
    const f = settleFont(viewOf, figureFont({ w: 760, h: 420 }));
    expect(f * shownScale(viewOf(f))).toBeGreaterThanOrEqual(9);
  });
  it('範囲が広がらなければ最初の大きさのまま', () => {
    expect(settleFont(() => ({ w: 300, h: 300 }), 18)).toBe(18);
  });
});
