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
