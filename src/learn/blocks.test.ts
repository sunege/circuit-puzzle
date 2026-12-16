import { describe, expect, it } from 'vitest';
import { blocksLabel, blocksLayout, textWidth } from './blocks';
import { parseChapter } from './chapters';
import type { BlocksFigure } from './types';
import { figure } from './validate';

const amp: BlocksFigure = {
  kind: 'blocks',
  blocks: [
    { label: '×10', sub: '20 dB' },
    { label: '×2', sub: '6 dB' },
  ],
  signals: ['V₁', 'V₂', 'V₃'],
};

describe('ブロック線図(ゲート 71)', () => {
  it('入る矢印・箱・矢印・箱・出る矢印が左から隙間なく並ぶ', () => {
    const lay = blocksLayout(amp);
    expect(lay.boxes).toHaveLength(2);
    expect(lay.arrows).toHaveLength(3);
    expect(lay.arrows[0]!.x2).toBe(lay.boxes[0]!.x);
    expect(lay.boxes[0]!.x + lay.boxes[0]!.w).toBe(lay.arrows[1]!.x1);
    expect(lay.arrows[1]!.x2).toBe(lay.boxes[1]!.x);
    expect(lay.arrows[2]!.x2).toBeLessThan(lay.width);
    for (const a of lay.arrows) expect(a.y).toBe(lay.boxes[0]!.y + lay.boxes[0]!.h / 2);
    expect(lay.arrows.map((a) => a.label)).toEqual(['V₁', 'V₂', 'V₃']);
  });

  it('長い名前の箱は広がり、箱の下の字がなければ下の段を取らない', () => {
    const wide = blocksLayout({ kind: 'blocks', blocks: [{ label: 'RC ローパス' }] });
    expect(wide.boxes[0]!.w).toBeGreaterThanOrEqual(textWidth('RC ローパス', 14));
    expect(wide.height).toBeLessThan(blocksLayout(amp).height);
    expect(textWidth('ab', 10)).toBeCloseTo(12);
    expect(textWidth('緩衝', 10)).toBeCloseTo(20);
  });

  it('上から入る入力があると、箱の上に段ができる', () => {
    const fig = { kind: 'blocks' as const, blocks: [{ label: 'くらべる', input: '刻み' }] };
    expect(figure(fig, 'f')).toEqual(fig);
    const lay = blocksLayout(fig);
    expect(lay.boxes[0]!.input).toBe('刻み');
    expect(lay.boxes[0]!.y).toBeGreaterThan(blocksLayout(amp).boxes[0]!.y);
    expect(blocksLabel(fig)).toBe('ブロック線図: くらべる(もう 1 つの入力 刻み)');
  });

  it('読み上げは左から右へ', () => {
    expect(blocksLabel(amp)).toBe('ブロック線図: V₁ → ×10(20 dB) → V₂ → ×2(6 dB) → V₃');
  });

  it('検証: blocks は 1〜4 個、signals は 1 つ多い数、字は 10 文字まで', () => {
    expect(figure(amp, 'f')).toEqual(amp);
    expect(figure({ kind: 'blocks', blocks: [{ label: 'a' }], signals: ['', 'out'] }, 'f')).toEqual({ kind: 'blocks', blocks: [{ label: 'a' }], signals: ['', 'out'] });
    expect(() => figure({ kind: 'blocks', blocks: [] }, 'f')).toThrow('blocks');
    expect(() => figure({ ...amp, signals: ['a', 'b'] }, 'f')).toThrow('signals');
    expect(() => figure({ kind: 'blocks', blocks: [{ label: 'あいうえおかきくけこさ' }] }, 'f')).toThrow('10 文字');
  });
});

describe('図を 2 つ並べる pair(ゲート 71)', () => {
  const table = { kind: 'table', head: ['a'], rows: [['1']] };
  it('ちょうど 2 つの図。caption は式が使える', () => {
    const f = figure({ kind: 'pair', figures: [amp, table], caption: '$x$ と y' }, 'f');
    expect(f.kind).toBe('pair');
    expect(f.caption).toBe('$x$ と y');
  });
  it('1 つ・3 つ・入れ子・読めない式は不正', () => {
    expect(() => figure({ kind: 'pair', figures: [amp] }, 'f')).toThrow('2 個');
    expect(() => figure({ kind: 'pair', figures: [amp, amp, amp] }, 'f')).toThrow('2 個');
    expect(() => figure({ kind: 'pair', figures: [amp, { kind: 'pair', figures: [amp, amp] }] }, 'f')).toThrow('pair');
    expect(() => figure({ kind: 'pair', figures: [amp, table], caption: '$\\frac{1}$' }, 'f')).toThrow('caption');
  });
});

describe('数値の問題(ゲート 71)', () => {
  const chapter = (card: object) => ({ id: 13, title: 't', lead: 'l', worlds: [], applied: true, lessons: [{ id: 'n-1', title: 't', lead: 'l', cards: [card], summary: ['s'], stages: [] }] });
  const base = { kind: 'number', title: 't', question: 'q', unit: 'V', answer: 1, hint: 'h', explain: 'e' };
  it('answerFigure を付けられ、unit は空でもよい', () => {
    const c = parseChapter(chapter({ ...base, unit: '', answerFigure: amp })).lessons[0]!.cards[0]!;
    expect(c.kind === 'number' && c.unit).toBe('');
    expect(c.kind === 'number' && c.answerFigure).toEqual(amp);
  });
  it('unit を省くのは不正', () => {
    const { unit: _, ...noUnit } = base;
    expect(() => parseChapter(chapter(noUnit))).toThrow('unit');
  });
});
