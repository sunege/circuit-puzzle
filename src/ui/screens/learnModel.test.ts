import { describe, expect, it } from 'vitest';
import { allChapters } from '../../learn/chapters';
import { heatBadge, readingLine, tweakDone } from './learnTweakModel';
import { answerText, canAdvance, chapterCountText, counterText, progressRatio } from './learnModel';

describe('learnModel', () => {
  it('カードの番号と進み具合', () => {
    expect(counterText(2, 7)).toBe('3 / 7');
    expect(counterText(7, 7)).toBe('7 / 7');
    expect(progressRatio([0, 1, 1], 4)).toBeCloseTo(0.5);
    expect(progressRatio([], 0)).toBe(0);
  });
  it('次へは済んだカードだけ', () => {
    expect(canAdvance([0, 2], 2)).toBe(true);
    expect(canAdvance([0, 2], 1)).toBe(false);
  });
  it('答えの文と章の修了数', () => {
    expect(answerText(900, 'Ω')).toBe('答え: 900 Ω');
    expect(answerText(1.414, '')).toBe('答え: 1.414');
    expect(chapterCountText(3, allChapters()[0].lessons)).toBe('3 / 9 修了');
  });
});

describe('learnTweakModel', () => {
  it('2 つ試したら済み', () => {
    expect(tweakDone(new Set([0]))).toBe(false);
    expect(tweakDone(new Set([0, 2]))).toBe(true);
  });
  it('札と読み値', () => {
    expect(heatBadge('ok')).toBeNull();
    expect(heatBadge('hot')).toBe('熱い');
    expect(heatBadge('burned')).toBe('焼けた');
    expect(readingLine('電流', '9.00 mA')).toBe('電流 9.00 mA');
  });
});
