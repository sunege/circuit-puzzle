import { describe, expect, it } from 'vitest';
import { POLES_SIZE, polesLabel, polesLayout, polyRoots, rootMarks, rootText } from './poles';
import type { PolesLayout } from './poles';
import type { Root } from './roots';
import type { PolesFigure } from './types';

function expectRoots(coefs: number[], want: [number, number][], digits = 4): void {
  const got = polyRoots(coefs);
  expect(got).toHaveLength(want.length);
  want.forEach(([re, im], i) => {
    expect(got[i]!.re).toBeCloseTo(re, digits);
    expect(got[i]!.im).toBeCloseTo(im, digits);
  });
}

const drum = { params: { L: 0.47, C: 3.2e-6, R: 6800 }, systems: [{ num: ['L/R', 0], den: ['L*C', 'L/R', 1] }] };
const cubic: PolesFigure = { kind: 'poles', systems: [{ num: [1], den: [1, 2, 2, 1] }], values: true };
const qs: PolesFigure = {
  kind: 'poles',
  systems: [2000, 500, 100].map((b, i) => ({ num: [1e6], den: [1, b, 1e6], label: `Q = ${[0.5, 2, 10][i]}` })),
  circle: { r: 1000, label: 'ω₀' },
  values: true,
};

/** 札どうしが重ならず、印と札が図の中にある */
function expectTidy(lay: PolesLayout): void {
  const texts = [...lay.values, ...(lay.circle?.label ? [lay.circle.label] : []), ...(lay.stableText ? [lay.stableText] : [])];
  texts.forEach((a, i) => {
    expect(a.box.x0).toBeGreaterThanOrEqual(0);
    expect(a.box.x1).toBeLessThanOrEqual(POLES_SIZE);
    for (const b of texts.slice(i + 1)) {
      const hit = a.box.x0 < b.box.x1 && b.box.x0 < a.box.x1 && a.box.y0 < b.box.y1 && b.box.y0 < a.box.y1;
      expect(hit, `${a.text} と ${b.text}`).toBe(false);
    }
  });
}

describe('polyRoots', () => {
  it('1〜4 次の根', () => {
    expectRoots([1e-3, 1], [[-1000, 0]]);
    expectRoots([1, 3, 2], [[-2, 0], [-1, 0]]);
    expectRoots([1, 2, 2, 1], [[-1, 0], [-0.5, 0.86603], [-0.5, -0.86603]]);
    expectRoots([1, 0, 0, 0, 1], [[-0.70711, 0.70711], [-0.70711, -0.70711], [0.70711, 0.70711], [0.70711, -0.70711]]);
    expectRoots([0, 1, 2], [[-2, 0]]);
    expectRoots([1, 0], [[0, 0]]);
    expectRoots([5], []);
  });

  it('共役の組は虚部の符号だけが違う', () => {
    const [, a, b] = polyRoots([1, 2, 2, 1]) as [Root, Root, Root];
    expect(a.re).toBe(b.re);
    expect(a.im).toBe(-b.im);
  });

  it('重なりは 1 つにまとめて数える(3 重・4 重も)', () => {
    expect(rootMarks(polyRoots([1, 2, 1]))).toEqual([{ re: -1, im: 0, count: 2 }]);
    for (const [coefs, count] of [[[1, 3, 3, 1], 3], [[1, 4, 6, 4, 1], 4]] as const) {
      const marks = rootMarks(polyRoots(coefs));
      expect(marks).toHaveLength(1);
      expect(marks[0]!.count).toBe(count);
      expect(marks[0]!.re).toBeCloseTo(-1, 9);
    }
    // (s² + s + 1)²
    expect(rootMarks(polyRoots([1, 2, 3, 2, 1])).map((m) => m.count)).toEqual([2, 2]);
  });

  it('ドラムのタンクの極とハイパスの零点', () => {
    const { L, C, R } = drum.params;
    expectRoots([L * C, L / R, 1], [[-22.978, 815.09], [-22.978, -815.09]], 2);
    expectRoots([1e-3, 0], [[0, 0]]);
  });
});

describe('rootText・polesLabel', () => {
  it('3 けたと k、共役の組', () => {
    expect(rootText({ re: -0.5, im: 0.8660254 })).toBe('−0.5 ± j0.866');
    expect(rootText({ re: -1000, im: 0 })).toBe('−1k');
    expect(rootText({ re: 0, im: 1000 })).toBe('±j1k');
    expect(rootText({ re: -22.978, im: 815.09 })).toBe('−23 ± j815');
  });

  it('読み上げ', () => {
    const fig: PolesFigure = { kind: 'poles', systems: [{ num: [1, 0], den: [1, 2, 2, 1], label: 'A' }] };
    expect(polesLabel(fig)).toBe('極と零点: A 極 −1、−0.5 ± j0.866、零点 0');
  });
});

describe('polesLayout', () => {
  it('範囲を省くと、縦横同じで 0 を含み、全部の根が枠の中', () => {
    const lay = polesLayout(cubic);
    expect(lay.re).toEqual([-2, 2]);
    expect(lay.im).toEqual([-2, 2]);
    expect(lay.plot.x1 - lay.plot.x0).toBe(lay.plot.y1 - lay.plot.y0);
    expect(lay.marks).toHaveLength(3);
    expect(lay.marks.every((m) => m.out === null)).toBe(true);
    expect(lay.values.map((v) => v.text)).toEqual(['−1', '−0.5 ± j0.866']);
    expectTidy(lay);
  });

  it('横だけ書くと縦は自動、範囲の外の根は三角', () => {
    const lay = polesLayout({ kind: 'poles', ...drum, re: { min: -100, max: 20 }, values: true });
    expect(lay.re).toEqual([-100, 20]);
    expect(lay.im).toEqual([-1000, 1000]);
    expect(lay.marks.every((m) => m.out === null)).toBe(true);
    const out = polesLayout({ kind: 'poles', ...drum, re: { min: -10, max: 10 } });
    const poles = out.marks.filter((m) => m.kind === 'pole');
    expect(poles.map((m) => m.out)).toEqual([{ x: -1, y: 0 }, { x: -1, y: 0 }]);
    expect(poles.every((m) => m.x === out.plot.x0)).toBe(true);
  });

  it('Q 違いの 3 系: 重なりの 2 と円、札が重ならない', () => {
    const lay = polesLayout(qs);
    expect(lay.re).toEqual([-2000, 2000]);
    expect(lay.marks.map((m) => m.count)).toEqual([2, 1, 1, 1, 1]);
    expect(lay.marks[0]!.countText?.text).toBe('2');
    expect(lay.circle!.rx).toBeCloseTo(lay.circle!.ry, 9);
    expect(lay.circle!.label?.text).toBe('ω₀');
    expect(lay.values).toHaveLength(3);
    expectTidy(lay);
  });
});
