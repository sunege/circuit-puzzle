// 単元の修了の記録(T141)。
import type { SaveData } from '../game/progress';
import type { ChapterDef } from './types';

export const LESSON_REWARD = 5;

export function isLearned(save: SaveData, id: string): boolean {
  return save.learned?.includes(id) === true;
}

/** 初めての修了なら learned の末尾に足してコインを足す。2 回目からは同じ save と 0。 */
export function applyLearned(save: SaveData, id: string): { save: SaveData; coinsEarned: number } {
  if (isLearned(save, id)) return { save, coinsEarned: 0 };
  return { save: { ...save, coins: save.coins + LESSON_REWARD, learned: [...(save.learned ?? []), id] }, coinsEarned: LESSON_REWARD };
}

export function learnedCount(save: SaveData, chapter: ChapterDef): number {
  return chapter.lessons.filter((l) => isLearned(save, l.id)).length;
}

function hasUnlearned(save: SaveData, chapter: ChapterDef): boolean {
  return learnedCount(save, chapter) < chapter.lessons.length;
}

/** 修了していない単元がある最初の章の id。全部修了なら最後の章の id(T153)。 */
export function currentChapterId(chapters: readonly ChapterDef[], save: SaveData): number {
  const c = chapters.find((ch) => hasUnlearned(save, ch)) ?? chapters[chapters.length - 1];
  return c.id;
}

/** ワールドの章のうち、修了していない単元がある最初の章。全部修了なら最初の章(T153)。 */
export function worldLearnTarget(chapters: readonly ChapterDef[], save: SaveData): ChapterDef {
  return chapters.find((ch) => hasUnlearned(save, ch)) ?? chapters[0];
}
