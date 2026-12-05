import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import { applyLearned } from '../learn/progress';
import { allChapters } from '../learn/chapters';
import { chapterNavItems, learnedText } from './chapterNav';
import { sumItems } from './sectionNav';

const chapters = allChapters();

describe('chapterNavItems(T236)', () => {
  it('章ごとに 番号・題・単元の数・修了の数。鍵はない', () => {
    const items = chapterNavItems(createInitialSave(), chapters);
    expect(items).toHaveLength(chapters.length);
    const c1 = chapters[0];
    expect(items[0]).toEqual({ id: 1, title: c1.title, sub: `単元 ${c1.lessons.length}`, got: 0, total: c1.lessons.length, complete: false, locked: false });
    expect(items.every((it) => !it.locked)).toBe(true);
  });

  it('修了した単元の数を数え、全部修了で complete', () => {
    let save = createInitialSave();
    const c1 = chapters[0];
    for (const l of c1.lessons) save = applyLearned(save, l.id).save;
    save = applyLearned(save, chapters[1].lessons[0].id).save;
    const items = chapterNavItems(save, chapters);
    expect(items[0]).toMatchObject({ got: c1.lessons.length, complete: true });
    expect(items[1]).toMatchObject({ got: 1, complete: false });
  });

  it('合計は全章の和', () => {
    let save = createInitialSave();
    save = applyLearned(save, chapters[0].lessons[0].id).save;
    const sum = sumItems(chapterNavItems(save, chapters));
    expect(sum).toEqual({ got: 1, total: chapters.reduce((n, c) => n + c.lessons.length, 0) });
    expect(learnedText(sum)).toBe(`修了 1 / ${sum.total}`);
  });
});
