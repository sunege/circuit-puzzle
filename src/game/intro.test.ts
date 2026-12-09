import { describe, expect, it } from 'vitest';
import { createInitialSave, shouldShowIntro } from './progress';
import type { SaveData } from './progress';
import { parseSave } from './save';

const emptyStage = { cleared: false, stars: { clear: false, precision: false, cost: false } };

describe('shouldShowIntro(T279)', () => {
  it('新しいセーブなら出す', () => {
    expect(shouldShowIntro(createInitialSave())).toBe(true);
  });
  it('introSeen があれば出さない', () => {
    expect(shouldShowIntro({ ...createInitialSave(), introSeen: true })).toBe(false);
  });
  it('stages に 1 つでもあれば出さない', () => {
    const save: SaveData = { ...createInitialSave(), stages: { 1: emptyStage } };
    expect(shouldShowIntro(save)).toBe(false);
  });
  it('learned があれば出さない', () => {
    expect(shouldShowIntro({ ...createInitialSave(), learned: ['a'] })).toBe(false);
  });
  it('lab があれば出さない', () => {
    expect(shouldShowIntro({ ...createInitialSave(), lab: { favorites: ['x'] } })).toBe(false);
  });
});

describe('introSeen の読み込み', () => {
  const base = JSON.parse(JSON.stringify(createInitialSave())) as Record<string, unknown>;
  it('true は残る', () => {
    expect(parseSave({ ...base, introSeen: true })?.introSeen).toBe(true);
  });
  it('変な値は捨てる', () => {
    for (const v of [1, 'true', false, null, {}]) {
      expect(parseSave({ ...base, introSeen: v })?.introSeen).toBeUndefined();
    }
  });
  it('ないセーブはそのまま読める', () => {
    expect(parseSave(base)?.introSeen).toBeUndefined();
  });
});
