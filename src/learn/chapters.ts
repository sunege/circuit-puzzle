// 単元の読み込みと検証(T141)。
import { allStages } from '../stages';
import { getLessonStage, isLessonStageId } from './stages';
import type { ChapterDef, LessonCard, LessonDef, LessonFigure, TweakOption } from './types';
import type { StageDef } from '../stages/types';
import chapter1 from './data/chapter1.json';

type Obj = Record<string, unknown>;

function fail(path: string, msg: string): never {
  throw new Error(`単元の定義が不正です: ${path} ${msg}`);
}
function obj(v: unknown, path: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'はオブジェクトでなければなりません');
  return v as Obj;
}
function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'は配列でなければなりません');
  return v as unknown[];
}
function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v === '') fail(path, 'は空でない文字列でなければなりません');
  return v as string;
}
function num(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'は有限の数でなければなりません');
  return v as number;
}
function strList(v: unknown, path: string, min: number, max: number): string[] {
  const a = arr(v, path);
  if (a.length < min || a.length > max) fail(path, `は ${min}〜${max} 個でなければなりません`);
  return a.map((x, i) => str(x, `${path}[${i}]`));
}

function lessonStage(v: unknown, path: string): StageDef {
  const id = num(v, path);
  if (!isLessonStageId(id)) fail(path, `の ${id} は単元の面ではありません`);
  try {
    return getLessonStage(id);
  } catch {
    return fail(path, `の単元の面 ${id} がありません`);
  }
}

function figure(v: unknown, path: string): LessonFigure {
  const o = obj(v, path);
  const stage = lessonStage(o.stage, `${path}.stage`);
  if (o.show !== 'fixed' && o.show !== 'reference') fail(`${path}.show`, "は 'fixed' か 'reference' でなければなりません");
  return { stage: stage.id, show: o.show };
}

function tweakOption(v: unknown, path: string, stage: StageDef, part: { type: string }): TweakOption {
  const o = obj(v, path);
  const label = str(o.label, `${path}.label`);
  const hasValue = o.value !== undefined;
  const hasRemove = o.remove !== undefined;
  if (hasValue === hasRemove) fail(path, 'は value か remove のどちらか一方だけを持ちます');
  if (hasRemove) {
    if (o.remove !== true) fail(`${path}.remove`, 'は true でなければなりません');
    return { label, remove: true };
  }
  const value = num(o.value, `${path}.value`);
  const list = (stage.allowedValues as Record<string, number[] | undefined> | undefined)?.[part.type];
  if (!list || !list.includes(value)) fail(`${path}.value`, `の ${value} が面 ${stage.id} の allowedValues(${part.type})にありません`);
  return { label, value };
}

function card(v: unknown, path: string): LessonCard {
  const o = obj(v, path);
  const fig = o.figure !== undefined ? { figure: figure(o.figure, `${path}.figure`) } : {};
  switch (o.kind) {
    case 'text': {
      const body = arr(o.body, `${path}.body`);
      if (body.length === 0) fail(`${path}.body`, 'は 1 つ以上必要です');
      return { kind: 'text', body: body.map((b, i) => str(b, `${path}.body[${i}]`)), ...fig };
    }
    case 'choice': {
      const question = str(o.question, `${path}.question`);
      const opts = arr(o.options, `${path}.options`);
      if (opts.length < 2 || opts.length > 4) fail(`${path}.options`, 'は 2〜4 個でなければなりません');
      let correct = 0;
      const options = opts.map((x, i) => {
        const q = obj(x, `${path}.options[${i}]`);
        const out: { label: string; correct?: true; why: string } = { label: str(q.label, `${path}.options[${i}].label`), why: str(q.why, `${path}.options[${i}].why`) };
        if (q.correct !== undefined) {
          if (q.correct !== true) fail(`${path}.options[${i}].correct`, 'は省略か true でなければなりません');
          out.correct = true;
          correct++;
        }
        return out;
      });
      if (correct !== 1) fail(`${path}.options`, `の correct: true はちょうど 1 つ必要です(${correct} 個)`);
      return { kind: 'choice', question, options, ...fig };
    }
    case 'number': {
      const out: Extract<LessonCard, { kind: 'number' }> = {
        kind: 'number',
        question: str(o.question, `${path}.question`),
        unit: str(o.unit, `${path}.unit`),
        answer: num(o.answer, `${path}.answer`),
        hint: str(o.hint, `${path}.hint`),
        explain: str(o.explain, `${path}.explain`),
        ...fig,
      };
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
      if (!part) fail(`${path}.part`, `の ${partId} が面 ${stage.id} にありません`);
      const opts = arr(o.options, `${path}.options`);
      if (opts.length < 2 || opts.length > 6) fail(`${path}.options`, 'は 2〜6 個でなければなりません');
      return {
        kind: 'tweak',
        stage: stage.id,
        part: partId,
        prompt: str(o.prompt, `${path}.prompt`),
        options: opts.map((x, i) => tweakOption(x, `${path}.options[${i}]`, stage, part)),
      };
    }
    case 'build': {
      const stage = lessonStage(o.stage, `${path}.stage`);
      return { kind: 'build', stage: stage.id, prompt: str(o.prompt, `${path}.prompt`) };
    }
    default:
      return fail(`${path}.kind`, 'は text・choice・number・tweak・build のどれかでなければなりません');
  }
}

function lesson(v: unknown, path: string, seen: Set<string>, puzzleIds: Set<number>): LessonDef {
  const o = obj(v, path);
  const id = str(o.id, `${path}.id`);
  if (seen.has(id)) fail(`${path}.id`, `の ${id} が重なっています`);
  seen.add(id);
  const cards = arr(o.cards, `${path}.cards`);
  if (cards.length === 0) fail(`${path}.cards`, 'は 1 つ以上必要です');
  const stages = arr(o.stages, `${path}.stages`).map((s, i) => {
    const n = num(s, `${path}.stages[${i}]`);
    if (!puzzleIds.has(n)) fail(`${path}.stages[${i}]`, `の ${n} は面にありません`);
    return n;
  });
  return {
    id,
    title: str(o.title, `${path}.title`),
    lead: str(o.lead, `${path}.lead`),
    cards: cards.map((c, i) => card(c, `${path}.cards[${i}]`)),
    summary: strList(o.summary, `${path}.summary`, 1, 4),
    stages,
  };
}

/** JSON から読んだ値を検証して ChapterDef にする。不正なら理由つきの Error。 */
export function parseChapter(raw: unknown, seen: Set<string> = new Set()): ChapterDef {
  const o = obj(raw, 'chapter');
  const id = num(o.id, 'id');
  if (!Number.isInteger(id) || id < 1) fail('id', 'は正の整数でなければなりません');
  const worlds = arr(o.worlds, 'worlds');
  if (worlds.length === 0) fail('worlds', 'は 1 つ以上必要です');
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
  };
}

let cache: ChapterDef[] | null = null;

export function allChapters(): ChapterDef[] {
  if (!cache) {
    const seen = new Set<string>();
    cache = [parseChapter(chapter1, seen)];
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
