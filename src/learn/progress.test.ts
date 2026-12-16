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
    expect(last).toBe(19);
    expect(currentChapterId(allChapters(), saveWith([...ids(1), ...ids(2), ...ids(3), ...ids(4), ...ids(5), ...ids(6), ...ids(7), ...ids(8), ...ids(9), ...ids(10), ...ids(11), ...ids(12), ...ids(13), ...ids(14), ...ids(15), ...ids(16), ...ids(17), ...ids(18)]))).toBe(last);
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
  it('ワールド 2 は第 4 章、ワールド 1 は第 4 章へ送らない', () => {
    const all = saveWith([...ids(1), ...ids(2), ...ids(3)]);
    expect(worldLearnTarget(chaptersForWorld(2), createInitialSave()).id).toBe(4);
    expect(chaptersForWorld(1).map((c) => c.id)).toEqual([1, 2, 3]);
    expect(worldLearnTarget(chaptersForWorld(1), all).id).toBe(1); // 全部修了なら最初の章
  });
  it('ワールド 6 は第 1 章、修了したら第 8 章', () => {
    const cs = chaptersForWorld(6);
    expect(worldLearnTarget(cs, createInitialSave()).id).toBe(1);
    expect(worldLearnTarget(cs, saveWith(ids(1))).id).toBe(8);
  });
});
