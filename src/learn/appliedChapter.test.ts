import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import { validateStage } from '../stages/validate';
import { chapterNavItems } from '../ui/chapterNav';
import lesson801 from './data/lesson801.json';
import { allChapters, checkChapterOrder, parseChapter } from './chapters';
import { isLessonStageId } from './stages';
import type { ChapterDef } from './types';

const rawLesson = (id: string, extra: object = {}) => ({
  id,
  title: id,
  lead: 'lead',
  cards: [{ kind: 'text', title: 't', body: ['b'] }],
  summary: ['s'],
  stages: [],
  ...extra,
});

const rawChapter = (extra: object = {}) => ({
  id: 11,
  title: '数学',
  lead: 'lead',
  worlds: [],
  applied: true,
  lessons: [rawLesson('x-1')],
  ...extra,
});

describe('応用編の章(T317)', () => {
  it('applied: true なら worlds が空でよい', () => {
    const c = parseChapter(rawChapter());
    expect(c.applied).toBe(true);
    expect(c.worlds).toEqual([]);
  });

  it('基本の章の worlds は 1 つ以上。applied は省略か true', () => {
    expect(() => parseChapter(rawChapter({ applied: undefined }))).toThrow('worlds');
    expect(parseChapter(rawChapter({ applied: undefined, worlds: [1] })).applied).toBeUndefined();
    for (const applied of [false, 'yes']) expect(() => parseChapter(rawChapter({ applied }))).toThrow('applied');
  });

  it('prereq は前に並ぶ単元の id(同じ章でも前の章でも)', () => {
    const seen = new Set(['a-1']);
    const c = parseChapter(rawChapter({ lessons: [rawLesson('x-1'), rawLesson('x-2', { prereq: ['a-1', 'x-1'] })] }), seen);
    expect(c.lessons[0]!.prereq).toBeUndefined();
    expect(c.lessons[1]!.prereq).toEqual(['a-1', 'x-1']);
  });

  it('prereq は自分・後ろ・ない id・重なり・0 個・4 個が不正', () => {
    const parse = (prereq: unknown) => () =>
      parseChapter(rawChapter({ lessons: [rawLesson('x-1'), rawLesson('x-2'), rawLesson('x-3'), rawLesson('x-4'), rawLesson('x-5', { prereq }), rawLesson('x-6')] }));
    expect(parse(['x-1', 'x-2', 'x-3'])).not.toThrow();
    for (const bad of [['x-5'], ['x-6'], ['nope'], ['x-1', 'x-1'], [], ['x-1', 'x-2', 'x-3', 'x-4'], 'x-1']) {
      expect(parse(bad), JSON.stringify(bad)).toThrow('prereq');
    }
  });

  it('並びは 基本のあとに応用。章の id は 1 から順', () => {
    const chapter = (id: number, applied: boolean): ChapterDef => ({ id, title: 't', lead: 'l', worlds: applied ? [] : [1], lessons: [], ...(applied ? { applied: true } : {}) });
    expect(() => checkChapterOrder([chapter(1, false), chapter(2, false), chapter(3, true), chapter(4, true)])).not.toThrow();
    expect(() => checkChapterOrder([chapter(1, false), chapter(2, true), chapter(3, false)])).toThrow('応用編');
    expect(() => checkChapterOrder([chapter(1, false), chapter(3, false)])).toThrow('id');
  });

  it('単元の面の id は 700〜799 と 800〜899', () => {
    for (const id of [700, 799, 800, 899]) expect(isLessonStageId(id), `${id}`).toBe(true);
    for (const id of [699, 900, 705.5]) expect(isLessonStageId(id), `${id}`).toBe(false);
    expect(validateStage({ ...lesson801, id: 705 }).lesson).toBe(true);
    expect(() => validateStage({ ...lesson801, id: 705, lesson: undefined })).toThrow('単元のステージ');
  });

  it('目次の小さな文字は、応用編の章だけ「応用・単元 N」', () => {
    const basic = allChapters()[0]!;
    const items = chapterNavItems(createInitialSave(), [basic, parseChapter(rawChapter())]);
    expect(items[0]!.sub).toBe(`単元 ${basic.lessons.length}`);
    expect(items[1]!.sub).toBe('応用・単元 1');
  });
});
