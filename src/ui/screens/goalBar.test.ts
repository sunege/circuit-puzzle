import { describe, expect, it } from 'vitest';
import { goalLine, hasGoalDetail } from './goalBar';

describe('目標の帯', () => {
  it('短い目標があればそれを出し、詳細がある', () => {
    const s = { goal: '長い全文。作り方の説明も入る', brief: '短い目標' };
    expect(goalLine(s)).toBe('短い目標');
    expect(hasGoalDetail(s)).toBe(true);
  });
  it('短い目標がなければ全文を出す(詳細は文がはみ出すときだけ)', () => {
    const s = { goal: 'OUT に 1.5 V の直流を出す' };
    expect(goalLine(s)).toBe(s.goal);
    expect(hasGoalDetail(s)).toBe(false);
  });
});
