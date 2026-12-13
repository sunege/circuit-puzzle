// 学ぶの一覧の章の目次(T236)の中身。DOM に触れない純粋な部分。
import type { SaveData } from '../game/progress';
import { learnedCount } from '../learn/progress';
import type { ChapterDef } from '../learn/types';
import type { SectionNavItem } from './sectionNav';

/** 目次の項目: 番号・題・単元の数・修了の数。学ぶには鍵がないので locked はいつも false。 */
export function chapterNavItems(save: SaveData, chapters: readonly ChapterDef[]): SectionNavItem[] {
  return chapters.map((chapter) => {
    const got = learnedCount(save, chapter);
    const total = chapter.lessons.length;
    return { id: chapter.id, title: chapter.title, sub: chapter.applied ? `応用・単元 ${total}` : `単元 ${total}`, got, total, complete: got === total, locked: false };
  });
}

/** 修了の数の文「修了 3 / 9」(目次の項目と、上の合計)。 */
export function learnedText(n: { got: number; total: number }): string {
  return `修了 ${n.got} / ${n.total}`;
}
