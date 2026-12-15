import { describe, expect, it } from 'vitest';
import { parseMath } from '../learn/math';
import { parseInline } from '../learn/richText';
import { mathSpec } from './learnMath';
import type { MathSpec } from './learnMath';

const spec = (tex: string): MathSpec => mathSpec(parseMath(tex));
const all = (s: MathSpec): MathSpec[] => [s, ...(s.children ?? []).flatMap(all)];
const byTag = (tex: string, tag: string): MathSpec[] => all(spec(tex)).filter((s) => s.tag === tag);
const byText = (tex: string, text: string): MathSpec => all(spec(tex)).find((s) => s.text === text)!;
/** 子まで含めた「タグ 文字」の形 */
const shape = (s: MathSpec): string => (s.text !== undefined ? `${s.tag} ${s.text}` : `${s.tag}(${(s.children ?? []).map(shape).join(', ')})`);

describe('mathSpec', () => {
  it('分数', () => {
    expect(shape(spec('i = C\\frac{dv}{dt}'))).toBe('mrow(mi i, mo =, mi C, mfrac(mrow(mi d, mi v), mrow(mi d, mi t)))');
  });

  it('立体の 1 字は mathvariant="normal"', () => {
    expect(byText('\\Delta V', 'Δ').attrs).toEqual({ mathvariant: 'normal' });
    expect(byText('\\Delta V', 'V').attrs).toBeUndefined();
    expect(byText('\\mathrm{rms}', 'rms').attrs).toBeUndefined();
  });

  it('かっこは \\left \\right だけ伸びる', () => {
    expect(byText('v(t)', '(').attrs).toEqual({ stretchy: 'false' });
    expect(byText('\\left( x \\right)', '(').attrs).toBeUndefined();
    expect(byText('\\left( x \\right)', ')').attrs).toBeUndefined();
  });

  it('Σ は munderover で movablelimits、∫ は msubsup', () => {
    const [sum] = byTag('\\sum_{n=1}^{\\infty} n', 'munderover');
    expect(sum!.children![0]).toEqual({ tag: 'mo', attrs: { movablelimits: 'true' }, text: '∑' });
    expect(byTag('\\lim_{t \\to 0} x', 'munder')[0]!.children![0]!.attrs).toEqual({ movablelimits: 'true' });
    expect(shape(byTag('\\int_0^T v', 'msubsup')[0]!)).toBe('msubsup(mo ∫, mn 0, mi T)');
  });

  it('右上が、はみ出す大文字に食い込まないように離す', () => {
    expect(shape(spec('V_\\mathrm{e}^2'))).toBe('msubsup(mi V, mi e, mrow(mspace(), mn 2))');
    expect(byTag('V^2', 'mspace')[0]!.attrs).toEqual({ width: '0.20em' });
    expect(shape(spec('T^2'))).toBe('msup(mi T, mrow(mspace(), mn 2))');
    expect(shape(spec('v^2'))).toBe('msup(mi v, mn 2)');
    expect(shape(spec('R^2'))).toBe('msup(mi R, mn 2)');
    expect(shape(spec('V_1'))).toBe('msub(mi V, mn 1)');
  });

  it('飾り・根号', () => {
    const dot = spec('\\dot{V}');
    expect(dot.attrs).toEqual({ accent: 'true' });
    expect(shape(dot)).toBe('mover(mi V, mpadded(mo ˙))');
    expect(dot.children?.[1]?.attrs).toEqual({ lspace: '0.1em', depth: '0', height: '0.2em', voffset: '-0.35em' });
    const over = spec('\\overline{ab}');
    expect(over.attrs).toEqual({ accent: 'true' });
    expect(over.tag).toBe('mover');
    expect(over.children?.[1]).toEqual({ tag: 'mo', attrs: { stretchy: 'true' }, text: '‾' });
    expect(spec('\\bar{x}').children?.[1]).toEqual({ tag: 'mo', text: '¯' });
    expect(shape(spec('\\sqrt[3]{x}'))).toBe('mroot(mi x, mn 3)');
    expect(shape(spec('\\sqrt{x}'))).toBe('msqrt(mi x)');
  });

  it('関数名のあとは、かっこでなければ細く空ける', () => {
    expect(byText('\\sin\\omega t', '⁡').attrs).toEqual({ rspace: '0.17em' });
    expect(byText('\\sin(x)', '⁡').attrs).toBeUndefined();
  });

  it('間隔と日本語', () => {
    expect(byTag('a\\,b', 'mspace')[0]!.attrs).toEqual({ width: '0.17em' });
    expect(spec('\\text{ 秒 }').text).toBe(' 秒 ');
  });
});

describe('強調の中の式', () => {
  it('式も強調になる', () => {
    expect(parseInline('**$i$ は**')).toEqual([{ tex: 'i', em: true }, { text: ' は', em: true }]);
  });
});
