import { describe, expect, it } from 'vitest';
import { ExprError, evalExpr, exprNames, parseExpr } from './expr';

const run = (src: string, env: Record<string, number> = {}): number => evalExpr(parseExpr(src), env);

describe('式の計算(T321)', () => {
  it('優先順位と関数・定数・params', () => {
    expect(run('2*sin(pi/6)')).toBeCloseTo(1);
    expect(run('-x^2', { x: 3 })).toBe(-9);
    expect(run('2^3^2')).toBe(512);
    expect(run('2^-1')).toBe(0.5);
    expect(run('(1+2)*3')).toBe(9);
    expect(run(' 8 - 3 - 2 ')).toBe(3);
    expect(run('exp(-t/(R*C))', { x: 1, R: 1000, C: 0.001 })).toBeCloseTo(Math.exp(-1));
    expect(run('1.5e3/3')).toBe(500);
    expect(run('log10(1000)')).toBeCloseTo(3);
    expect(run('ln(e)')).toBeCloseTo(1);
  });

  it('sgn と floor(T328)', () => {
    expect(run('sgn(x)', { x: -2 })).toBe(-1);
    expect(run('sgn(x)', { x: 0 })).toBe(0);
    expect(run('sgn(x)', { x: 3 })).toBe(1);
    expect(run('floor(2.7)')).toBe(2);
    expect(run('floor(-0.5)')).toBe(-1);
    const saw = 'x/pi - 2*floor((x+pi)/(2*pi))';
    expect(run(saw, { x: Math.PI / 2 })).toBeCloseTo(0.5);
    expect(run(saw, { x: (3 * Math.PI) / 2 })).toBeCloseTo(-0.5);
  });

  it('計算できない点はそのまま返す', () => {
    expect(run('1/x', { x: 0 })).toBe(Infinity);
    expect(run('sqrt(-1)')).toBeNaN();
  });

  it('使う名前', () => {
    expect(exprNames(parseExpr('A*sin(w*x+phi)')).sort()).toEqual(['A', 'phi', 'w', 'x']);
    expect(exprNames(parseExpr('pi*e'))).toEqual([]);
    expect(exprNames(parseExpr('t+x'))).toEqual(['x']);
  });

  it('読めない式は ExprError', () => {
    for (const src of ['2x', 'sin x', 'foo(1)', '(1+2', '1+', '3 $ 4', '', '2(x)', '1)', '*2']) {
      expect(() => parseExpr(src), src).toThrow(ExprError);
    }
    expect(() => parseExpr('2 x')).toThrow('3 文字目: 掛け算は * で書きます');
  });
});
