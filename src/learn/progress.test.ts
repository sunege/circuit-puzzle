import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import { allChapters, chaptersForWorld } from './chapters';
import { currentChapterId, worldLearnTarget } from './progress';

function saveWith(ids: string[]) {
  return { ...createInitialSave(), learned: ids };
}
const ids = (n: number) => allChapters()[n - 1].lessons.map((l) => l.id);

describe('currentChapterId', () => {
  it('何も修了していない → 1', () => {
    expect(currentChapterId(allChapters(), createInitialSave())).toBe(1);
  });
  it('第 1 章を修了 → 2', () => {
    expect(currentChapterId(allChapters(), saveWith(ids(1)))).toBe(2);
  });
  it('全部修了 → 最後の章', () => {
    const last = allChapters().length;
    expect(currentChapterId(allChapters(), saveWith([...ids(1), ...ids(2)]))).toBe(last);
  });
});

describe('worldLearnTarget', () => {
  it('ワールド 1', () => {
    const cs = chaptersForWorld(1);
    expect(cs.length).toBeGreaterThan(1);
    expect(worldLearnTarget(cs, createInitialSave()).id).toBe(1);
    expect(worldLearnTarget(cs, saveWith(ids(1))).id).toBe(2);
    expect(worldLearnTarget(cs, saveWith([...ids(1), ...ids(2)])).id).toBe(3);
  });
  it('ワールド 6 はいつも第 1 章', () => {
    const cs = chaptersForWorld(6);
    expect(worldLearnTarget(cs, createInitialSave()).id).toBe(1);
    expect(worldLearnTarget(cs, saveWith(ids(1))).id).toBe(1);
  });
});
