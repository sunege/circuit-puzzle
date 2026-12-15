import { describe, expect, it } from 'vitest';
import { parseNumberInput } from '../learn/check';
import { EMPTY_CALC, answerInput, calcExprText, formatCalc, pressCalc } from './learnCalcModel';
import type { CalcKey, CalcState } from './learnCalcModel';

/** 空白区切りのキー。数はまとめて書ける(「12.5」) */
function type(keys: string, from: CalcState = EMPTY_CALC): CalcState {
  const list = keys.split(' ').flatMap((k) => (/^[\d.]+$/.test(k) ? [...k] : [k])) as CalcKey[];
  return list.reduce(pressCalc, from);
}
const value = (keys: string): number => type(`${keys} =`).result ?? Number.NaN;
const shown = (keys: string): string => calcExprText(type(keys).tokens);

describe('電卓の計算', () => {
  it('四則の順序とかっこ', () => {
    expect(value('2 + 3 * 4')).toBe(14);
    expect(value('( 2 + 3 ) * 4')).toBe(20);
    expect(value('9 * 2 / ( 1 + 2')).toBeCloseTo(6); // 閉じ忘れは終わりで閉じる
  });
  it('2 乗・逆数は直前の値だけに掛かる', () => {
    expect(value('2 + 3 sq')).toBe(11);
    expect(value('( 2 + 3 ) sq')).toBe(25);
    expect(value('2 sq inv')).toBeCloseTo(0.25);
    expect(value('2 sq sq')).toBe(16);
    expect(value('- 3 sq')).toBe(-9);
    expect(value('sqrt 9 ) sq')).toBeCloseTo(9);
  });
  it('平方根・π・e', () => {
    expect(value('sqrt 2')).toBeCloseTo(Math.SQRT2);
    expect(value('2 pi')).toBeCloseTo(2 * Math.PI);
    expect(value('e sq inv')).toBeCloseTo(Math.exp(-2));
  });
  it('×10ⁿ は 1 つの数として結び付く', () => {
    expect(value('1 / 100 exp - 6')).toBeCloseTo(1e4);
    expect(value('1 / ( 2 pi * 10 exp 3 * 1 exp - 6 )')).toBeCloseTo(15.915, 2);
    expect(value('2 * exp 3')).toBe(2000);
  });
  it('= のあと: 演算子は結果の続き、数は新しい式、消すは打ち直し', () => {
    const a = type('1 / 3 =');
    expect(type('* 3 =', a).result).toBeCloseTo(1, 12); // 丸めない値で続ける
    expect(type('inv =', a).result).toBeCloseTo(3);
    expect(type('sqrt =', type('4 =')).result).toBe(2);
    expect(type('sq =', type('2 - 5 =')).result).toBe(9); // 負の結果もかっこ付き
    expect(type('7 + 1 =', a).result).toBe(8);
    expect(type('back 4 =', a).result).toBe(0.25);
  });
  it('途中の式と計算できない式は理由を出し、続けて直せる', () => {
    expect(type('2 + =').error).toBe('式が途中です');
    expect(type('2 exp - =').error).toBe('式が途中です');
    expect(type('1 / 0 =').error).toContain('計算できません');
    expect(type('sqrt - 4 =').error).toContain('計算できません');
    expect(type('3 =', type('2 + =')).result).toBe(5);
    expect(type('=')).toEqual(EMPTY_CALC);
    expect(type('2 + 3 clear')).toEqual(EMPTY_CALC);
  });
});

describe('電卓の入力と表示', () => {
  it('式の見せ方', () => {
    expect(shown('2 pi')).toBe('2 × π');
    expect(shown('1 / 100 exp - 6')).toBe('1 ÷ 100×10⁻⁶');
    expect(shown('1 exp')).toBe('1×10ⁿ');
    expect(shown('3 * - 2')).toBe('3 × −2');
    expect(shown('5 - ( - 2 ) sq')).toBe('5 − (−2)²');
    expect(shown('sqrt 2 ) inv')).toBe('√(2)⁻¹');
    expect(calcExprText(type('sq', type('2 - 5 =')).tokens)).toBe('(−3)²');
  });
  it('おかしな並びを受け付けない', () => {
    expect(shown('2 + *')).toBe('2 ×');
    expect(shown('2 * - +')).toBe('2 +');
    expect(shown('* 2 )')).toBe('2');
    expect(shown('0 0 5')).toBe('5');
    expect(shown('1.2.3')).toBe('1.23');
    expect(shown('.5')).toBe('0.5');
    expect(shown('( )')).toBe('(');
    expect(shown('1 exp 123')).toBe('1×10¹²');
  });
  it('1 文字ずつ消す', () => {
    expect(shown('12 exp - 6 back')).toBe('12×10⁻ⁿ');
    expect(shown('12 exp back back')).toBe('1');
    expect(shown('sqrt back')).toBe('');
  });
  it('結果の表示', () => {
    expect(formatCalc(0.1 + 0.2)).toBe('0.3');
    expect(formatCalc(Math.PI)).toBe('3.141592654');
    expect(formatCalc(-4.5e-5)).toBe('−4.5×10⁻⁵');
    expect(formatCalc(1500)).toBe('1500');
    expect(formatCalc(1e10)).toBe('1×10¹⁰');
    expect(formatCalc(9999999999.9999)).toBe('1×10¹⁰');
  });
  it('答えの欄へ入れる文字は、答え合わせがそのまま読める', () => {
    for (const v of [0, 1500, -20.0432, 0.367879441, 4.7e-8, 123456789, 999999.7]) {
      const n = parseNumberInput(answerInput(v));
      expect(n).not.toBeNull();
      expect(Math.abs((n ?? Number.NaN) - v)).toBeLessThanOrEqual(1e-5 * Math.abs(v));
    }
    expect(answerInput(0.00045)).toBe('0.00045');
    expect(answerInput(1500)).toBe('1500');
  });
});
