import { describe, expect, it } from 'vitest';
import { allChapters, parseChapter } from './chapters';
import { figureBoard } from './figure';
import { illustNames, illustSvg } from './illust';
import { hasPairedEmphasis, parseInline } from './richText';
import { getLessonStage } from './stages';
import type { CircuitFigure, LessonCard } from './types';

describe('parseInline', () => {
  it('分ける', () => {
    expect(parseInline('ただの文')).toEqual([{ text: 'ただの文', em: false }]);
    expect(parseInline('a**b**c')).toEqual([{ text: 'a', em: false }, { text: 'b', em: true }, { text: 'c', em: false }]);
    expect(parseInline('**a**b**c**')).toEqual([{ text: 'a', em: true }, { text: 'b', em: false }, { text: 'c', em: true }]);
    expect(parseInline('**先頭**と末尾**')).toEqual([{ text: '先頭', em: true }, { text: 'と末尾', em: false }]);
    expect(parseInline('')).toEqual([]);
  });
  it('hasPairedEmphasis', () => {
    expect(hasPairedEmphasis('a')).toBe(true);
    expect(hasPairedEmphasis('**a**')).toBe(true);
    expect(hasPairedEmphasis('**a')).toBe(false);
    expect(hasPairedEmphasis('**a** **b')).toBe(false);
  });
});

describe('挿し絵', () => {
  it('読める', () => {
    expect(illustNames()).toContain('narrow-pipe');
    expect(illustSvg('narrow-pipe')).toContain('<svg');
    expect(() => illustSvg('nothing')).toThrow();
  });
});

function card(lessonId: string, title: string): LessonCard {
  const c = allChapters()[0]!.lessons.find((l) => l.id === lessonId)!.cards.find((x) => x.title === title);
  if (!c) throw new Error(`no card ${title}`);
  return c;
}

describe('figureBoard', () => {
  it('抵抗の値と外した部品', () => {
    const c = card('c1-ohm', '電流を求める');
    if (c.kind !== 'number' || c.figure?.kind !== 'circuit') throw new Error('figure');
    const board = figureBoard(getLessonStage(c.figure.stage), c.figure);
    expect(board.parts.find((p) => p.id === 'p1')?.value).toBe(3000);
    const t = card('c1-tester', '切れていると?');
    if (t.kind !== 'choice' || t.figure?.kind !== 'circuit') throw new Error('figure');
    const b2 = figureBoard(getLessonStage(t.figure.stage), t.figure);
    expect(b2.parts.find((p) => p.id === 'p2')).toBeUndefined();
    expect(b2.parts.find((p) => p.id === 'p1')).toBeDefined();
  });
});

describe('第 1 章のデータ', () => {
  const cards = allChapters().flatMap((c) => c.lessons.flatMap((l) => l.cards.map((x) => ({ l: l.id, x }))));
  it('すべてのカードに見出し', () => {
    for (const { l, x } of cards) expect(x.title.length, l).toBeGreaterThan(0);
  });
  it('text・choice・number に図がある', () => {
    for (const { l, x } of cards) {
      if (x.kind !== 'text' && x.kind !== 'choice' && x.kind !== 'number') continue;
      const ok = x.figure !== undefined || (x.kind === 'choice' && x.options.every((o) => o.figure !== undefined));
      expect(ok, `${l} ${x.title}`).toBe(true);
    }
  });
});

describe('parseChapter の新しい拒否', () => {
  const withCard = (c: unknown) => {
    const ch = JSON.parse(JSON.stringify(allChapters()[0])) as { lessons: { cards: unknown[] }[] };
    ch.lessons = [{ ...ch.lessons[0]!, cards: [c] }];
    return ch;
  };
  const text = (over: Record<string, unknown>) => ({ kind: 'text', title: 't', body: ['x'], ...over });
  const circuit = (over: Record<string, unknown>) => text({ figure: { kind: 'circuit', stage: 803, show: 'reference', ...over } });
  const opt = (label: string, figure?: unknown) => ({ label, why: 'w', ...(label === 'a' ? { correct: true } : {}), ...(figure ? { figure } : {}) });
  it('受け入れ', () => {
    expect(() => parseChapter(withCard(text({})))).not.toThrow();
    expect(() => parseChapter(withCard(circuit({ set: { p1: 3000 }, callouts: [{ part: 'a1', text: 'x' }] })))).not.toThrow();
  });
  it('title・強調', () => {
    expect(() => parseChapter(withCard({ kind: 'text', body: ['x'] }))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(withCard(text({ title: 'あ'.repeat(25) })))).toThrow();
    expect(() => parseChapter(withCard(text({ body: ['**a'] })))).toThrow('**');
    expect(() => parseChapter(withCard(text({ body: [{ kind: 'point', text: '**a' }] })))).toThrow();
  });
  it('図', () => {
    expect(() => parseChapter(withCard(circuit({ set: { p1: 1234 } })))).toThrow('allowedValues');
    expect(() => parseChapter(withCard(circuit({ set: { zz: 1000 } })))).toThrow();
    expect(() => parseChapter(withCard(circuit({ callouts: [{ part: 'a1', marker: 'OUT', text: 'x' }] })))).toThrow();
    expect(() => parseChapter(withCard(circuit({ remove: ['p1'], highlight: ['p1'] })))).toThrow();
    expect(() => parseChapter(withCard(circuit({ stage: 733, tagOut: ['OP 出力'] })))).not.toThrow();
    expect(() => parseChapter(withCard(circuit({ stage: 733, tagOut: ['ない印'] })))).toThrow('tagOut');
    expect(() => parseChapter(withCard(circuit({ stage: 733, tagOut: [] })))).toThrow('tagOut');
    expect(() => parseChapter(withCard(circuit({ stage: 733, tagOut: Array(5).fill('OP 出力') })))).toThrow('1〜4 個');
    expect(() => parseChapter(withCard(text({ figure: { kind: 'illust', name: 'nothing', alt: 'a' } })))).toThrow();
    const lv = (steps: string[]) => text({ figure: { kind: 'levels', points: [{ label: 'a', v: 0 }, { label: 'b', v: 1 }], steps } });
    expect(() => parseChapter(withCard(lv(['x'])))).not.toThrow();
    expect(() => parseChapter(withCard(lv(['x', 'y'])))).toThrow();
  });
  it('選択肢の図は全部かゼロ', () => {
    const fig = { kind: 'circuit', stage: 803, show: 'reference' } satisfies Partial<CircuitFigure>;
    const choice = (options: unknown[]) => ({ kind: 'choice', title: 't', question: 'q', options });
    expect(() => parseChapter(withCard(choice([opt('a', fig), opt('b', fig)])))).not.toThrow();
    expect(() => parseChapter(withCard(choice([opt('a', fig), opt('b')])))).toThrow();
  });
});
