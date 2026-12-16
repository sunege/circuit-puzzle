import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { parseSave } from '../game/save';
import { evaluateBoard } from '../stages/evaluate';
import { validateStage } from '../stages/validate';
import { allChapters, chapterOf, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId, parseChapter } from './chapters';
import { isNumberCorrect, parseNumberInput } from './check';
import { applyLearned, isLearned, learnedCount } from './progress';
import { getLessonStage, lessonStages } from './stages';
import { tweakBoard, tweakReadings } from './tweak';
import type { LessonCard } from './types';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;
type NumberCard = Extract<LessonCard, { kind: 'number' }>;

describe('データ', () => {
  it('章・単元・面が通る', () => {
    expect(allChapters()).toHaveLength(19);
    expect(allChapters()[0]?.lessons).toHaveLength(9);
    expect(allChapters()[1]?.lessons.map((l) => l.id)).toEqual(['c2-time', 'c2-capacitor', 'c2-tau', 'c2-discharge']);
    expect(lessonStages()).toHaveLength(151);
    expect(lessonNo('c2-tau')).toBe('2-3');
    expect(lessonsForStage(6).map((l) => l.id)).toEqual(['c2-capacitor', 'c2-tau']);
    expect(lessonNo('c1-ohm')).toBe('1-3');
    expect(nextLessonId('c1-tester')).toBe('c1-kirchhoff');
    expect(nextLessonId('c1-kirchhoff')).toBe('c2-time');
    expect(nextLessonId('c2-discharge')).toBe('c3-ac');
    expect(nextLessonId('c3-bridge')).toBe('c4-pot');
    expect(nextLessonId('c4-divlow')).toBe('c5-coil');
    expect(nextLessonId('c5-pi')).toBe('c6-led');
    expect(lessonNo('c3-smooth')).toBe('3-4');
    const c3 = allChapters()[2]!;
    expect(c3.lessons.map((l) => l.id)).toEqual(['c3-ac', 'c3-diode', 'c3-halfwave', 'c3-smooth', 'c3-bridge']);
    expect(c3.lessons.map((l) => l.cards.length)).toEqual([9, 8, 7, 8, 8]);
    expect(lessonsForStage(8).map((l) => l.id)).toEqual(['c3-diode', 'c3-halfwave']);
    expect(lessonsForStage(9).map((l) => l.id)).toEqual(['c3-smooth']);
    expect(lessonsForStage(33).map((l) => l.id)).toEqual(['c3-bridge']);
    expect(lessonsForStage(10).map((l) => l.id)).toEqual(['c3-bridge']);
    expect(lessonNo('c4-lowpass')).toBe('4-3');
    expect(allChapters()[3]!.lessons.map((l) => l.id)).toEqual(['c4-pot', 'c4-square', 'c4-lowpass', 'c4-highpass', 'c4-divlow']);
    expect(allChapters()[3]!.lessons.map((l) => l.cards.length)).toEqual([10, 8, 7, 8, 8]);
    expect(lessonsForStage(11).map((l) => l.id)).toEqual(['c4-pot']);
    expect(lessonsForStage(12).map((l) => l.id)).toEqual(['c4-square', 'c4-lowpass']);
    expect(lessonsForStage(13).map((l) => l.id)).toEqual(['c4-highpass']);
    expect(lessonsForStage(14).map((l) => l.id)).toEqual(['c2-tau', 'c4-pot']);
    expect(lessonsForStage(15).map((l) => l.id)).toEqual(['c4-divlow']);
    expect(chaptersForWorld(1).map((c) => c.id)).toEqual([1, 2, 3]);
    expect(nextLessonId('c1-voltage')).toBe('c1-current');
    expect(lessonsForStage(32).map((l) => l.id)).toEqual(['c1-current', 'c1-ohm']);
    expect(chaptersForWorld(2).map((c) => c.id)).toEqual([4]);
    expect(chaptersForWorld(6).map((c) => c.id)).toEqual([1, 8]);
    expect(chapterOf('c1-ohm').id).toBe(1);
  });

  it('build の想定解が合格する', () => {
    for (const l of allChapters().flatMap((c) => c.lessons)) {
      for (const c of l.cards) {
        if (c.kind !== 'build') continue;
        const stage = getLessonStage(c.stage);
        const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
        if (stage.blackBox) {
          expect(ev.issues, `${l.id} ${c.stage}`).toEqual([]);
          expect(stage.blackBox.choices.filter((x) => x.correct).length, `${l.id} ${c.stage}`).toBe(1);
        } else expect(ev.judge?.passed, `${l.id} ${c.stage}`).toBe(true);
      }
    }
  });

  it('間違いの盤は通らない', () => {
    const run = (id: number, edit: (b: BoardState) => BoardState) => {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, edit(stage.reference), stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.judge?.passed, `${id}`).toBe(false);
    };
    run(801, (b) => ({ ...b, parts: b.parts.slice(0, 1), wires: [] })); // 電池 1 個
    run(802, (b) => ({ ...b, wires: [] })); // 線なし
    run(804, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: 3000 })) }));
    run(806, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: 1000 })) }));
    run(807, (b) => ({ ...b, parts: b.parts.slice(0, 1) })); // 抵抗 1 本
    const val = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: v })) });
    run(810, (b) => ({ ...b, parts: [], wires: [] }));
    const setVal = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: v })) });
    const none = (b: BoardState): BoardState => ({ ...b, parts: [] });
    const diode = (x: number, y: number, rot: 0 | 90 | 180 | 270) => (b: BoardState): BoardState => ({ ...b, parts: [{ id: 'p1', type: 'diode', x, y, rot }] });
    for (const v of [4700, 20000]) run(821, setVal(v));
    run(821, none);
    run(822, none);
    run(822, diode(10, 3, 180));
    run(824, none);
    run(824, diode(8, 8, 180));
    for (const v of [0.0001, 0.00033]) run(825, setVal(v));
    run(825, none);
    run(826, none);
    run(826, diode(4, 8, 90));
    run(810, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, timing: { start: 0, flips: [1] } })) }));
    run(812, val(0.00001));
    run(812, val(0.001));
    for (const v of [1000, 10000, 47000]) run(813, val(v));
    for (const v of [1000, 100000]) run(814, val(v));
  });
});

function reading(lessonId: string, stageId: number, index: number): ReturnType<typeof tweakReadings> {
  const card = getLesson(lessonId).cards.find((c): c is TweakCard => c.kind === 'tweak' && c.stage === stageId);
  if (!card) throw new Error('no tweak');
  const stage = getLessonStage(stageId);
  return tweakReadings(stage, card, tweakBoard(stage, card, index));
}

describe('tweakReadings', () => {
  const texts = (r: ReturnType<typeof tweakReadings>) => r.readings.map((x) => x.text);
  it('c1-ohm', () => {
    expect([0, 1, 2, 3].map((i) => texts(reading('c1-ohm', 803, i))[0])).toEqual(['9.00 mA', '6.00 mA', '4.50 mA', '3.00 mA']);
  });
  it('c1-series', () => {
    expect([0, 1, 2, 3].map((i) => texts(reading('c1-series', 805, i)))).toEqual([
      ['4.50 mA', '4.50 V'],
      ['3.00 mA', '6.00 V'],
      ['2.25 mA', '6.75 V'],
      ['0.978 mA', '8.02 V'],
    ]);
  });
  it('c1-power', () => {
    const rs = [0, 1, 2, 3, 4].map((i) => reading('c1-power', 808, i));
    expect(rs.map((r) => texts(r)[0])).toEqual(['9.00 mA', '19.1 mA', '40.9 mA', '89.9 mA', '191 mA']);
    expect(rs.map((r) => r.heat)).toEqual(['ok', 'ok', 'ok', 'hot', 'burned']);
  });
  it('c1-tester', () => {
    expect(texts(reading('c1-tester', 809, 0))).toEqual(['3.00 mA', '6.00 V', '3.00 V']);
    const open = reading('c1-tester', 809, 1);
    expect(texts(open)).toEqual(['0 mA', '9.00 V', '0 V']);
    expect(open.heat).toBe('ok');
  });
});

describe('parseNumberInput / isNumberCorrect', () => {
  it('読む', () => {
    expect(parseNumberInput('20')).toBe(20);
    expect(parseNumberInput('２０')).toBe(20);
    expect(parseNumberInput('0.9')).toBe(0.9);
    expect(parseNumberInput('０．９')).toBe(0.9);
    expect(parseNumberInput('1,000')).toBe(1000);
    expect(parseNumberInput(' 3 ')).toBe(3);
    expect(parseNumberInput('−2')).toBe(-2);
    expect(parseNumberInput('－２')).toBe(-2);
    expect(parseNumberInput('')).toBeNull();
    expect(parseNumberInput('abc')).toBeNull();
    expect(parseNumberInput('1ー2')).toBeNull();
  });
  it('答え合わせ', () => {
    const c: NumberCard = { kind: 'number', title: 't', question: 'q', unit: 'Ω', answer: 900, hint: 'h', explain: 'e' };
    expect(isNumberCorrect(c, 900)).toBe(true);
    expect(isNumberCorrect(c, 910)).toBe(true);
    expect(isNumberCorrect(c, 930)).toBe(false);
    expect(isNumberCorrect({ ...c, tolerance: 0.1 }, 980)).toBe(true);
    expect(isNumberCorrect({ ...c, answer: 0 }, 0)).toBe(true);
    expect(isNumberCorrect({ ...c, answer: 0 }, 0.1)).toBe(false);
  });
});

describe('parseChapter の拒否', () => {
  const base = () => JSON.parse(JSON.stringify(allChapters()[0])) as ReturnType<typeof structuredClone>;
  const withCards = (cards: unknown[], extra: Record<string, unknown> = {}) => {
    const c = base() as { lessons: { cards: unknown[]; [k: string]: unknown }[] };
    c.lessons = [{ ...c.lessons[0]!, cards, ...extra }];
    return c;
  };
  const choice = (opts: unknown[]) => ({ kind: 'choice', title: 't', question: 'q', options: opts });
  const o = (correct: boolean) => ({ label: 'a', why: 'w', ...(correct ? { correct: true } : {}) });
  it('正解の数', () => {
    expect(() => parseChapter(withCards([choice([o(true), o(true)])]))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(withCards([choice([o(false), o(false)])]))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(withCards([choice([o(true), o(false)])]))).not.toThrow();
  });
  it('answerFigure', () => {
    const fig = { kind: 'circuit', stage: 803, show: 'reference' };
    const withAns = (a: unknown) => ({ ...choice([o(true), o(false)]), answerFigure: a });
    const c = parseChapter(withCards([withAns(fig)])) as { lessons: { cards: { answerFigure?: unknown }[] }[] };
    expect(c.lessons[0]!.cards[0]!.answerFigure).toMatchObject({ kind: 'circuit', stage: 803 });
    expect(() => parseChapter(withCards([withAns({ kind: 'circuit', stage: 849, show: 'reference' })]))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(withCards([withAns({ kind: 'nope' })]))).toThrow('単元の定義が不正です');
  });
  it('面・部品・値', () => {
    expect(() => parseChapter(withCards([{ kind: 'build', title: 't', stage: 849, prompt: 'p' }]))).toThrow();
    const tw = (over: Record<string, unknown>, opts: unknown[] = [{ label: 'a', value: 1000 }, { label: 'b', value: 2000 }]) => ({ kind: 'tweak', title: 't', stage: 803, part: 'p1', prompt: 'p', options: opts, ...over });
    expect(() => parseChapter(withCards([tw({})]))).not.toThrow();
    expect(() => parseChapter(withCards([tw({}, [{ label: 'a', value: 1000 }, { label: 'b', value: 1234 }])]))).toThrow();
    expect(() => parseChapter(withCards([tw({ part: 'zz' })]))).toThrow();
    expect(() => parseChapter(withCards([tw({}, [{ label: 'a', value: 1000, remove: true }, { label: 'b', value: 2000 }])]))).toThrow();
  });
  it('id の重なりと面', () => {
    const c = base() as { lessons: { id: string }[] };
    c.lessons[1]!.id = c.lessons[0]!.id;
    expect(() => parseChapter(c)).toThrow();
    expect(() => parseChapter(withCards([{ kind: 'text', title: 't', body: ['x'] }], { stages: [9999] }))).toThrow();
  });
});

describe('学んだ記録', () => {
  it('applyLearned', () => {
    const s0 = createInitialSave();
    const a = applyLearned(s0, 'c1-ohm');
    expect(a.coinsEarned).toBe(5);
    expect(a.save.coins).toBe(s0.coins + 5);
    expect(isLearned(a.save, 'c1-ohm')).toBe(true);
    const b = applyLearned(a.save, 'c1-ohm');
    expect(b.coinsEarned).toBe(0);
    expect(b.save).toBe(a.save);
    expect(learnedCount(a.save, allChapters()[0]!)).toBe(1);
  });
  it('parseSave', () => {
    const a = applyLearned(applyLearned(createInitialSave(), 'c1-ohm').save, 'c1-series').save;
    expect(parseSave(JSON.parse(JSON.stringify(a)))?.learned).toEqual(['c1-ohm', 'c1-series']);
    expect(parseSave({ ...a, learned: ['x', 'x'] })?.learned).toEqual(['x']);
    const bad = parseSave({ ...a, learned: 3 });
    expect(bad).not.toBeNull();
    expect(bad?.learned).toBeUndefined();
    expect(parseSave({ ...a, learned: [] })?.learned).toBeUndefined();
  });
});

describe('validateStage の lesson', () => {
  const raw = (): Record<string, unknown> => JSON.parse(JSON.stringify(lessonStages()[0]));
  it('受け入れ・拒否', () => {
    expect(() => validateStage(raw())).not.toThrow();
    expect(() => validateStage({ ...raw(), id: 699 })).toThrow();
    expect(() => validateStage({ ...raw(), lab: true })).toThrow();
    const noLesson = raw();
    delete noLesson.lesson;
    expect(() => validateStage(noLesson)).toThrow();
    expect(() => validateStage({ ...raw(), lesson: false })).toThrow();
  });
});
