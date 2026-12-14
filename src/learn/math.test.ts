import { describe, expect, it } from 'vitest';
import { allChapters, parseChapter } from './chapters';
import { MathError, mathError, parseMath, splitMath } from './math';
import type { MathNode } from './math';
import { hasPairedEmphasis, parseInline } from './richText';
import { block } from './validate';

const mi = (v: string): MathNode => ({ t: 'mi', v });
const mn = (v: string): MathNode => ({ t: 'mn', v });

/** 木の中の全部の節 */
function all(n: MathNode): MathNode[] {
  const kids: (MathNode | undefined)[] =
    n.t === 'row' ? n.c
    : n.t === 'frac' ? [n.num, n.den]
    : n.t === 'sqrt' ? [n.c, n.index]
    : n.t === 'script' ? [n.base, n.sub, n.sup]
    : n.t === 'limits' ? [n.base, n.under, n.over]
    : n.t === 'accent' ? [n.base]
    : [];
  return [n, ...kids.flatMap((k) => (k ? all(k) : []))];
}
const find = (src: string, v: string): MathNode[] => all(parseMath(src)).filter((n) => 'v' in n && n.v === v);

describe('parseMath', () => {
  it('spec の式が読める', () => {
    for (const src of [
      'i = C\\frac{dv}{dt}',
      'v(t) = V\\left(1 - e^{-t/RC}\\right)',
      'V_\\mathrm{rms} = \\sqrt{\\frac{1}{T}\\int_0^T v^2\\,dt}',
      '\\dot{Z}_C = \\frac{1}{j\\omega C}',
      '\\mathcal{L}[e^{-at}] = \\frac{1}{s+a}',
      '\\Delta V \\approx \\frac{I}{2fC}',
      '\\sum_{n=1}^{\\infty} \\frac{1}{n^2}',
      '\\sqrt[3]{x}',
      "f'(t)",
      '\\text{電圧} = 12.5\\,\\mathrm{V}',
      '\\sin\\omega t',
    ]) {
      expect(() => parseMath(src), src).not.toThrow();
    }
  });

  it('文字・数・記号', () => {
    expect(parseMath('RC')).toEqual({ t: 'row', c: [mi('R'), mi('C')] });
    expect(parseMath('12.5')).toEqual(mn('12.5'));
    expect(parseMath('-')).toEqual({ t: 'mo', v: '−' });
    expect(parseMath('\\le')).toEqual(parseMath('\\leq'));
    expect(parseMath('\\Delta')).toEqual({ t: 'mi', v: 'Δ', upright: true });
    expect(parseMath('\\delta')).toEqual(mi('δ'));
    expect(parseMath('\\mathrm{rms}')).toEqual({ t: 'mi', v: 'rms', upright: true });
    expect(parseMath('\\mathrm V')).toEqual({ t: 'mi', v: 'V', upright: true });
    expect(parseMath('\\mathcal{F}')).toEqual({ t: 'mi', v: 'ℱ', upright: true });
    expect(parseMath('\\text{ 電圧 }')).toEqual({ t: 'mtext', v: ' 電圧 ' });
    expect(parseMath('\\dot{V}')).toEqual({ t: 'accent', base: mi('V'), mark: '˙' });
    expect(parseMath('\\quad')).toEqual({ t: 'space', em: 1 });
  });

  it('T320: 逆三角関数・記号・\\overline', () => {
    expect(find('\\phi = -\\arctan\\omega RC', 'arctan')).toEqual([{ t: 'mi', v: 'arctan', upright: true }]);
    expect(find('\\arcsin(x)', 'arcsin')).toEqual([{ t: 'mi', v: 'arcsin', upright: true }]);
    expect(find('\\arccos x', 'arccos')).toEqual([{ t: 'mi', v: 'arccos', upright: true }]);
    expect(() => parseMath('\\arcsin(x)')).not.toThrow();
    expect(find('R_1 \\parallel R_2', '∥')).toEqual([{ t: 'mo', v: '∥' }]);
    expect(find('a \\equiv b', '≡')).toEqual([{ t: 'mo', v: '≡' }]);
    expect(find('x \\sim y', '∼')).toEqual([{ t: 'mo', v: '∼' }]);
    expect(parseMath('\\overline{z}')).toEqual({ t: 'accent', base: mi('z'), mark: '‾', stretchy: true });
    expect(parseMath('\\overline z')).toEqual(parseMath('\\overline{z}'));
    expect(parseMath('\\overline{V_1 + V_2}').t).toBe('accent');
    expect(parseMath('\\bar{z}')).toEqual({ t: 'accent', base: mi('z'), mark: '¯' });
    expect(() => parseMath('\\overline{')).toThrow(MathError);
  });

  it('かっこは \\left \\right だけ伸びる', () => {
    expect(find('v(t)', '(')).toEqual([{ t: 'mo', v: '(', stretchy: false }]);
    expect(find('\\left( x \\right)', '(')).toEqual([{ t: 'mo', v: '(', stretchy: true }]);
    expect(find('\\left. x \\right|_0^T', '|')).toEqual([{ t: 'mo', v: '|', stretchy: true }]);
  });

  it('添え字', () => {
    expect(parseMath('x^2_1')).toEqual(parseMath('x_1^2'));
    expect(parseMath('x^12')).toEqual({ t: 'row', c: [{ t: 'script', base: mi('x'), sup: mn('1') }, mn('2')] });
    expect(parseMath("f''")).toEqual({ t: 'script', base: mi('f'), sup: { t: 'mo', v: '′′' } });
    expect(parseMath('\\sum_{n=1}^{\\infty}').t).toBe('limits');
    expect(parseMath('\\lim_{t\\to\\infty}').t).toBe('limits');
    expect(parseMath('\\int_0^T').t).toBe('script');
  });

  it('関数名のあとに見えない関数適用', () => {
    const apply = { t: 'mo', v: '⁡' };
    expect(parseMath('\\sin x')).toEqual({ t: 'row', c: [{ t: 'mi', v: 'sin', upright: true }, apply, mi('x')] });
    const sq = parseMath('\\sin^2 x');
    expect(sq.t === 'row' && sq.c.map((n) => n.t)).toEqual(['script', 'mo', 'mi']);
  });

  it('読めないときは MathError(命令名か位置つき)', () => {
    const cases: [string, string][] = [
      ['\\foo', '\\foo(1 文字目)'],
      ['\\constructor', '使えない命令'],
      ['\\frac{1}', '\\frac'],
      ['{a', '{ が閉じていません(1 文字目)'],
      ['a}', '文字目'],
      ['x^2^3', '^ が 2 回'],
      ['x_1_2', '_ が 2 回'],
      ['電圧 = 1', '\\text{…}'],
      ['', '空の式'],
      ['   ', '空の式'],
      ['\\mathcal{A}', '\\mathcal'],
      ['\\left( x', '\\right'],
      ['x \\right)', '\\left'],
      ['^2', '文字目'],
      ['{}', '文字目'],
      ['\\text{a{b}}', '\\text'],
      ['a . b', '文字目'],
      ['x\\', '文字目'],
    ];
    for (const [src, part] of cases) {
      expect(() => parseMath(src), src).toThrow(MathError);
      expect(() => parseMath(src), src).toThrow(part);
    }
  });
});

describe('splitMath と強調', () => {
  it('$ で分ける', () => {
    expect(splitMath('a $x$ b')).toEqual([{ math: false, text: 'a ' }, { math: true, tex: 'x' }, { math: false, text: ' b' }]);
    expect(splitMath('5 \\$ です')).toEqual([{ math: false, text: '5 $ です' }]);
    expect(splitMath('$a\\$b$')).toEqual([{ math: true, tex: 'a\\$b' }]);
    expect(() => splitMath('$x')).toThrow(MathError);
    expect(mathError('$x$ と $\\foo$')).toContain('\\foo');
    expect(mathError('ただの文')).toBeNull();
  });
  it('parseInline', () => {
    expect(parseInline('**電流 $i$ は**大事')).toEqual([
      { text: '電流 ', em: true },
      { tex: 'i', em: true },
      { text: ' は', em: true },
      { text: '大事', em: false },
    ]);
    expect(parseInline('$a**b$')).toEqual([{ tex: 'a**b', em: false }]);
    expect(hasPairedEmphasis('$**$ **x**')).toBe(true);
    expect(hasPairedEmphasis('$**$ **x')).toBe(false);
  });
});

describe('式の検証', () => {
  const withCard = (c: unknown) => {
    const ch = JSON.parse(JSON.stringify(allChapters()[0])) as { lessons: { cards: unknown[] }[] };
    ch.lessons = [{ ...ch.lessons[0]!, cards: [c] }];
    return ch;
  };
  it('本文と選択肢の label', () => {
    expect(() => parseChapter(withCard({ kind: 'text', title: 't', body: ['$\\foo$'] }))).toThrow('cards[0].body[0] の式: 使えない命令 \\foo(1 文字目)');
    const choice = (label: string) => ({ kind: 'choice', title: 't', question: 'q', options: [{ label, why: 'w', correct: true }, { label: 'b', why: 'w' }] });
    expect(() => parseChapter(withCard(choice('$x$')))).not.toThrow();
    expect(() => parseChapter(withCard(choice('$x$$')))).toThrow('options[0].label の式');
  });
  it('式の箱は text と tex のどちらか一方', () => {
    expect(block({ kind: 'formula', tex: 'v = RI', caption: 'c' }, 'b')).toEqual({ kind: 'formula', tex: 'v = RI', caption: 'c' });
    expect(() => block({ kind: 'formula', text: 'v', tex: 'v' }, 'b')).toThrow('どちらか一方');
    expect(() => block({ kind: 'formula' }, 'b')).toThrow('どちらか一方');
    expect(() => block({ kind: 'formula', tex: '$v$' }, 'b')).toThrow('b.tex の式');
  });
  it('今の章は通る', () => {
    expect(allChapters().length).toBeGreaterThanOrEqual(10);
  });
});
