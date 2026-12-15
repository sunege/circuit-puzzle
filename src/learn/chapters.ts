// 単元の読み込みと検証(T141)。
import { CATALOG } from '../board/catalog';
import { roundSetting, timingProblem } from '../board/model';
import { allStages } from '../stages';
import { getLessonStage } from './stages';
import type { ChapterDef, LessonCard, LessonDef, LessonFigure, TweakOption } from './types';
import { arr, block, fail, figure, lessonStage, num, obj, rich, richList, str, title, waveFromS } from './validate';
import type { StageDef } from '../stages/types';
import chapter1 from './data/chapter1.json';
import chapter2 from './data/chapter2.json';
import chapter3 from './data/chapter3.json';
import chapter4 from './data/chapter4.json';
import chapter5 from './data/chapter5.json';
import chapter6 from './data/chapter6.json';
import chapter7 from './data/chapter7.json';
import chapter8 from './data/chapter8.json';
import chapter9 from './data/chapter9.json';
import chapter10 from './data/chapter10.json';
import chapter11 from './data/chapter11.json';
import chapter12 from './data/chapter12.json';
import chapter13 from './data/chapter13.json';
import chapter14 from './data/chapter14.json';
import chapter15 from './data/chapter15.json';
import chapter16 from './data/chapter16.json';
import chapter17 from './data/chapter17.json';
import chapter18 from './data/chapter18.json';

function tweakOption(v: unknown, path: string, stage: StageDef, part: { type: string }): TweakOption {
  const o = obj(v, path);
  const label = str(o.label, `${path}.label`);
  const hasValue = o.value !== undefined;
  const hasRemove = o.remove !== undefined;
  const hasFlips = o.flips !== undefined;
  const hasHz = o.hz !== undefined;
  const hasSetting = o.setting !== undefined;
  if ([hasValue, hasRemove, hasFlips, hasHz, hasSetting].filter(Boolean).length !== 1) fail(path, 'は value・remove・flips・hz・setting のどれか 1 つだけを持ちます');
  if (hasSetting) {
    if (!(part.type in CATALOG) || !CATALOG[part.type as keyof typeof CATALOG].adjustable) fail(`${path}.setting`, `は 可変抵抗・可変コンデンサにだけ付けられます(${part.type})`);
    const setting = num(o.setting, `${path}.setting`);
    if (!(setting >= 0 && setting <= 1)) fail(`${path}.setting`, `は 0 以上 1 以下でなければなりません(${setting})`);
    if (roundSetting(setting) !== setting) fail(`${path}.setting`, `は 0.001 刻みでなければなりません(${setting})`);
    return { label, setting };
  }
  if (hasHz) {
    if (part.type !== 'acSource') fail(`${path}.hz`, `は 交流電源にだけ付けられます(${part.type})`);
    const hz = num(o.hz, `${path}.hz`);
    if (!(hz > 0 && hz <= 100000)) fail(`${path}.hz`, `は 0 より大きく 100000 以下でなければなりません(${hz})`);
    return { label, hz };
  }
  if (hasFlips) {
    if (part.type !== 'switch' && part.type !== 'spdt') fail(`${path}.flips`, `は スイッチか切替スイッチにだけ付けられます(${part.type})`);
    const flips = arr(o.flips, `${path}.flips`).map((x, i) => num(x, `${path}.flips[${i}]`));
    const problem = timingProblem({ start: 0, flips }, stage.durationS);
    if (problem) fail(`${path}.flips`, `が不正です: ${problem}`);
    return { label, flips };
  }
  if (hasRemove) {
    if (o.remove !== true) fail(`${path}.remove`, 'は true でなければなりません');
    return { label, remove: true };
  }
  const value = num(o.value, `${path}.value`);
  const list = (stage.allowedValues as Record<string, number[] | undefined> | undefined)?.[part.type];
  if (!list || !list.includes(value)) fail(`${path}.value`, `の ${value} がステージ ${stage.id} の allowedValues(${part.type})にありません`);
  return { label, value };
}

function card(v: unknown, path: string): LessonCard {
  const o = obj(v, path);
  const fig = o.figure !== undefined ? { figure: figure(o.figure, `${path}.figure`) } : {};
  const t = title(o.title, `${path}.title`);
  switch (o.kind) {
    case 'text': {
      const body = arr(o.body, `${path}.body`);
      if (body.length === 0) fail(`${path}.body`, 'は 1 つ以上必要です');
      return { kind: 'text', title: t, body: body.map((b, i) => block(b, `${path}.body[${i}]`)), ...fig };
    }
    case 'choice': {
      const question = rich(o.question, `${path}.question`);
      const opts = arr(o.options, `${path}.options`);
      if (opts.length < 2 || opts.length > 4) fail(`${path}.options`, 'は 2〜4 個でなければなりません');
      let correct = 0;
      const options = opts.map((x, i) => {
        const q = obj(x, `${path}.options[${i}]`);
        const out: { label: string; correct?: true; why: string; figure?: LessonFigure } = { label: rich(q.label, `${path}.options[${i}].label`), why: rich(q.why, `${path}.options[${i}].why`) };
        if (q.figure !== undefined) out.figure = figure(q.figure, `${path}.options[${i}].figure`);
        if (q.correct !== undefined) {
          if (q.correct !== true) fail(`${path}.options[${i}].correct`, 'は省略か true でなければなりません');
          out.correct = true;
          correct++;
        }
        return out;
      });
      if (correct !== 1) fail(`${path}.options`, `の correct: true はちょうど 1 つ必要です(${correct} 個)`);
      if (options.some((x) => x.figure) && !options.every((x) => x.figure)) fail(`${path}.options`, 'の figure は全部の選択肢にあるか、どれにもないかです');
      const ans = o.answerFigure !== undefined ? { answerFigure: figure(o.answerFigure, `${path}.answerFigure`) } : {};
      return { kind: 'choice', title: t, question, options, ...fig, ...ans };
    }
    case 'number': {
      const out: Extract<LessonCard, { kind: 'number' }> = {
        kind: 'number',
        title: t,
        question: rich(o.question, `${path}.question`),
        unit: o.unit === '' ? '' : str(o.unit, `${path}.unit`),
        answer: num(o.answer, `${path}.answer`),
        hint: rich(o.hint, `${path}.hint`),
        explain: rich(o.explain, `${path}.explain`),
        ...fig,
      };
      if (o.answerFigure !== undefined) out.answerFigure = figure(o.answerFigure, `${path}.answerFigure`);
      if (o.tolerance !== undefined) {
        const t = num(o.tolerance, `${path}.tolerance`);
        if (!(t > 0 && t <= 0.5)) fail(`${path}.tolerance`, 'は 0 より大きく 0.5 以下でなければなりません');
        out.tolerance = t;
      }
      return out;
    }
    case 'tweak': {
      const stage = lessonStage(o.stage, `${path}.stage`);
      const partId = str(o.part, `${path}.part`);
      const part = [...stage.fixedParts, ...stage.reference.parts].find((p) => p.id === partId);
      if (!part) fail(`${path}.part`, `の ${partId} がステージ ${stage.id} にありません`);
      const opts = arr(o.options, `${path}.options`);
      if (opts.length < 2 || opts.length > 6) fail(`${path}.options`, 'は 2〜6 個でなければなりません');
      const out: Extract<LessonCard, { kind: 'tweak' }> = {
        kind: 'tweak',
        title: t,
        stage: stage.id,
        part: partId,
        prompt: rich(o.prompt, `${path}.prompt`),
        options: opts.map((x, i) => tweakOption(x, `${path}.options[${i}]`, stage, part)),
      };
      if (o.view !== undefined) {
        if (o.view !== 'readings' && o.view !== 'wave') fail(`${path}.view`, "は 'readings' か 'wave' でなければなりません");
        out.view = o.view;
      }
      if (o.probe !== undefined) {
        if (o.view !== 'wave') fail(`${path}.probe`, "は view が 'wave' のときだけ付けられます");
        out.probe = str(o.probe, `${path}.probe`);
        if (!stage.probes.some((p) => p.label === out.probe)) fail(`${path}.probe`, `の ${out.probe} がステージ ${stage.id} の測定点にありません`);
      }
      if (o.fromS !== undefined) {
        if (o.view !== 'wave') fail(`${path}.fromS`, "は view が 'wave' のときだけ付けられます");
        out.fromS = waveFromS(o.fromS, `${path}.fromS`, stage.durationS);
      }
      return out;
    }
    case 'build': {
      const stage = lessonStage(o.stage, `${path}.stage`);
      return { kind: 'build', title: t, stage: stage.id, prompt: rich(o.prompt, `${path}.prompt`) };
    }
    default:
      return fail(`${path}.kind`, 'は text・choice・number・tweak・build のどれかでなければなりません');
  }
}

function prereqList(v: unknown, path: string, earlier: ReadonlySet<string>): string[] {
  const list = arr(v, path);
  if (list.length < 1 || list.length > 3) fail(path, 'は 1〜3 個でなければなりません');
  const ids = list.map((x, i) => {
    const id = str(x, `${path}[${i}]`);
    if (!earlier.has(id)) fail(`${path}[${i}]`, `の ${id} は前に並ぶ単元ではありません`);
    return id;
  });
  if (new Set(ids).size !== ids.length) fail(path, 'が重なっています');
  return ids;
}

function lesson(v: unknown, path: string, seen: Set<string>, puzzleIds: Set<number>): LessonDef {
  const o = obj(v, path);
  const id = str(o.id, `${path}.id`);
  if (seen.has(id)) fail(`${path}.id`, `の ${id} が重なっています`);
  // 自分を `seen` に足す前に確かめる(前に並ぶ単元だけが入っている)
  const pre = o.prereq === undefined ? {} : { prereq: prereqList(o.prereq, `${path}.prereq`, seen) };
  seen.add(id);
  const cards = arr(o.cards, `${path}.cards`);
  if (cards.length === 0) fail(`${path}.cards`, 'は 1 つ以上必要です');
  const stages = arr(o.stages, `${path}.stages`).map((s, i) => {
    const n = num(s, `${path}.stages[${i}]`);
    if (!puzzleIds.has(n)) fail(`${path}.stages[${i}]`, `の ${n} はステージにありません`);
    return n;
  });
  return {
    id,
    title: str(o.title, `${path}.title`),
    lead: str(o.lead, `${path}.lead`),
    cards: cards.map((c, i) => card(c, `${path}.cards[${i}]`)),
    summary: richList(o.summary, `${path}.summary`, 1, 4),
    stages,
    ...pre,
  };
}

/** JSON から読んだ値を検証して ChapterDef にする。不正なら理由つきの Error。 */
export function parseChapter(raw: unknown, seen: Set<string> = new Set()): ChapterDef {
  const o = obj(raw, 'chapter');
  const id = num(o.id, 'id');
  if (!Number.isInteger(id) || id < 1) fail('id', 'は正の整数でなければなりません');
  if (o.applied !== undefined && o.applied !== true) fail('applied', 'は省略か true でなければなりません');
  const applied = o.applied === true;
  const worlds = arr(o.worlds, 'worlds');
  if (worlds.length === 0 && !applied) fail('worlds', 'は 1 つ以上必要です(空でよいのは応用編の章だけ)');
  const lessons = arr(o.lessons, 'lessons');
  if (lessons.length === 0) fail('lessons', 'は 1 つ以上必要です');
  const puzzleIds = new Set(allStages().map((s) => s.id));
  return {
    id,
    title: str(o.title, 'title'),
    lead: str(o.lead, 'lead'),
    worlds: worlds.map((w, i) => {
      const n = num(w, `worlds[${i}]`);
      if (!Number.isInteger(n) || n < 1) fail(`worlds[${i}]`, 'は 1 以上の整数でなければなりません');
      return n;
    }),
    lessons: lessons.map((l, i) => lesson(l, `lessons[${i}]`, seen, puzzleIds)),
    ...(applied ? { applied: true as const } : {}),
  };
}

/** 章の並びの検証: id は 1 から順、応用編の章のあとに基本の章は来ない。不正なら Error。 */
export function checkChapterOrder(chapters: readonly ChapterDef[]): void {
  let applied = false;
  chapters.forEach((c, i) => {
    if (c.id !== i + 1) fail(`chapters[${i}].id`, `は ${i + 1} でなければなりません(${c.id})`);
    if (applied && !c.applied) fail(`chapters[${i}]`, `の第 ${c.id} 章: 応用編の章のあとに基本の章は置けません`);
    if (c.applied) applied = true;
  });
}

let cache: ChapterDef[] | null = null;

export function allChapters(): ChapterDef[] {
  if (!cache) {
    const seen = new Set<string>();
    const chapters = [parseChapter(chapter1, seen), parseChapter(chapter2, seen), parseChapter(chapter3, seen), parseChapter(chapter4, seen), parseChapter(chapter5, seen), parseChapter(chapter6, seen), parseChapter(chapter7, seen), parseChapter(chapter8, seen), parseChapter(chapter9, seen), parseChapter(chapter10, seen), parseChapter(chapter11, seen), parseChapter(chapter12, seen), parseChapter(chapter13, seen), parseChapter(chapter14, seen), parseChapter(chapter15, seen), parseChapter(chapter16, seen), parseChapter(chapter17, seen), parseChapter(chapter18, seen)];
    checkChapterOrder(chapters);
    cache = chapters;
  }
  return cache;
}

function allLessons(): LessonDef[] {
  return allChapters().flatMap((c) => c.lessons);
}

export function getLesson(id: string): LessonDef {
  const l = allLessons().find((x) => x.id === id);
  if (!l) throw new Error(`単元 ${id} はありません`);
  return l;
}

export function chapterOf(id: string): ChapterDef {
  const c = allChapters().find((ch) => ch.lessons.some((l) => l.id === id));
  if (!c) throw new Error(`単元 ${id} はありません`);
  return c;
}

/** 章の番号-章の中の順。例 '1-3' */
export function lessonNo(id: string): string {
  const c = chapterOf(id);
  return `${c.id}-${c.lessons.findIndex((l) => l.id === id) + 1}`;
}

export function nextLessonId(id: string): string | null {
  const list = allLessons();
  const i = list.findIndex((l) => l.id === id);
  if (i < 0) throw new Error(`単元 ${id} はありません`);
  return list[i + 1]?.id ?? null;
}

export function lessonsForStage(stageId: number): LessonDef[] {
  return allLessons().filter((l) => l.stages.includes(stageId));
}

export function chaptersForWorld(worldId: number): ChapterDef[] {
  return allChapters().filter((c) => c.worlds.includes(worldId));
}
