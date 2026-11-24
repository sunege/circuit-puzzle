import { describe, expect, it } from 'vitest';
import { boardCost } from '../../stages/cost';
import { getStage } from '../../stages';
import { costComparison, costVerdict } from './reference';

describe('想定解のコスト比較', () => {
  it('文言: 「想定解 15 コイン / あなた 20 コイン」', () => {
    expect(costComparison(15, 20)).toBe('想定解 15 コイン / あなた 20 コイン');
  });

  it('一言: 安い・同じ・高い', () => {
    expect(costVerdict(15, 10)).toBe('想定解より安く作れました');
    expect(costVerdict(15, 15)).toBe('想定解と同じコストです');
    expect(costVerdict(15, 20)).toBe('想定解より 5 コイン多くかかっています');
  });

  it('面 6 の想定解のコストは 0 より大きい(固定部品は数えない)', () => {
    expect(boardCost(getStage(6).reference)).toBeGreaterThan(0);
  });
});
