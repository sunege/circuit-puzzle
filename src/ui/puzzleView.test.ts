import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { LAB_STAGE } from '../stages/lab';
import { canScope, canViewPuzzle } from './puzzleView';

describe('canViewPuzzle・canScope', () => {
  it('電圧の波形の面は出し、電流だけの面(面 3 の mA)は出さない', () => {
    expect(canViewPuzzle(getStage(24))).toBe(true);
    expect(canScope(getStage(24))).toBe(true);
    expect(canViewPuzzle(getStage(3))).toBe(false);
    expect(canScope(getStage(3))).toBe(false);
  });

  it('オシロは論理の判定のパズルの面にも出し、単元の面には出さない(T306)', () => {
    for (const id of [60, 68, 71]) {
      expect(canScope(getStage(id))).toBe(true);
      expect(canViewPuzzle(getStage(id))).toBe(false);
    }
    expect(getStage(65).judge.type).toBe('waveform');
    expect(canScope(getStage(65))).toBe(true);
    expect(canScope({ ...getStage(68), lesson: true })).toBe(false);
  });

  it('オシロはブラックボックスの面(44)に出し、実験室・単元の面には出さない', () => {
    expect(canViewPuzzle(getStage(44))).toBe(false);
    expect(canScope(getStage(44))).toBe(true);
    expect(canScope(LAB_STAGE)).toBe(false);
    expect(canScope({ ...getStage(24), lesson: true })).toBe(false);
  });
});
