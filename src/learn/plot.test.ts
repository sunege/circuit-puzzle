import { describe, expect, it } from 'vitest';
import { piLabel, plotData } from './plot';
import type { PlotFigure } from './types';
import { figure } from './validate';

const good: PlotFigure = {
  kind: 'plot',
  x: { from: 0, to: 6.2832, pi: true },
  curves: [{ y: 'sin(x)', label: 'sin' }, { y: 'cos(x)', dash: true }],
};
const check = (change: object): PlotFigure => figure({ ...good, ...change }, 'fig') as PlotFigure;

describe('関数のグラフの検証(T321)', () => {
  it('正しい図が通る', () => {
    expect(figure(good, 'fig')).toEqual(good);
    const full = {
      ...good,
      x: { from: 0, to: 4, label: 't', step: 1 },
      y: { from: -3, to: 3, label: 'y', step: 1 },
      curves: [{ y: 'A*sin(w*t)' }],
      params: { A: 2, w: 3 },
      marks: [{ x: 1, text: '縦' }, { y: 2, text: '横' }, { x: 1, y: 1, text: '点' }],
      caption: '図',
    };
    expect(figure(full, 'fig')).toEqual(full);
  });

  it.each([
    [{ curves: [{ y: 'R*x' }] }, '知らない名前 R'],
    [{ curves: [{ y: '2x' }] }, '掛け算は * で書きます'],
    [{ curves: [{ y: 'sqrt(-1)' }] }, '描ける点が 2 つ以上'],
    [{ curves: [{ y: 'x', label: 'a'.repeat(13) }] }, 'label は 12 文字まで'],
    [{ curves: Array.from({ length: 5 }, () => ({ y: 'x' })) }, 'curves は 1〜4 個'],
    [{ params: { pi: 3 } }, '予約されています'],
    [{ params: { sgn: 1 } }, '予約されています'],
    [{ params: { floor: 1 } }, '予約されています'],
    [{ params: { '1a': 3 } }, '英字で始まる'],
    [{ x: { from: 1, to: 1 } }, 'より大きく'],
    [{ x: { from: 0, to: 1, step: 0 } }, 'step は 0 より大きい'],
    [{ y: { from: 1, to: 0 } }, 'より大きく'],
    [{ marks: [{ x: 1, text: 'a'.repeat(17) }] }, 'text は 16 文字まで'],
    [{ marks: [{ x: 7, text: 'a' }] }, 'marks[0].x は 0〜6.2832'],
    [{ y: { from: -1, to: 1 }, marks: [{ y: 2, text: 'a' }] }, 'marks[0].y は -1〜1'],
    [{ marks: [{ text: 'a' }] }, 'x か y'],
  ])('%j は理由つきで不正', (change, reason) => {
    expect(() => check(change)).toThrow('単元の定義が不正です');
    expect(() => check(change)).toThrow(reason);
  });
});

describe('関数のグラフの計算(T321)', () => {
  it('点・自動の範囲・π の目盛り', () => {
    const d = plotData(good);
    expect(d.xs).toHaveLength(401);
    expect(d.xs[400]).toBe(6.2832);
    expect(d.curves).toHaveLength(2);
    expect(d.curves[0]).toHaveLength(401);
    expect(d.yRange).toEqual([-1.5, 1.5]);
    expect(d.yTicks.map((t) => t.label)).toEqual(['-1.5', '-1', '-0.5', '0', '0.5', '1', '1.5']);
    expect(d.xTicks.map((t) => t.label)).toEqual(['0', 'π/2', 'π', '3π/2', '2π']);
  });

  it('端を丸めて書いても端の目盛りが出る', () => {
    const d = plotData({ ...good, x: { from: -3.1416, to: 6.283, pi: true } });
    expect(d.xTicks.map((t) => t.label)).toEqual(['−π', '−π/2', '0', 'π/2', 'π', '3π/2', '2π']);
    expect(d.xTicks.every((t) => t.value >= -3.1416 && t.value <= 6.283)).toBe(true);
  });

  it('計算できない点と大きすぎる点は null', () => {
    const d = plotData({ kind: 'plot', x: { from: -1, to: 1 }, curves: [{ y: '1/x' }] });
    expect(d.curves[0]![200]).toBeNull();
    expect(d.curves[0]![0]).toBe(-1);
  });

  it('書いた y の範囲と目盛り', () => {
    const d = plotData({ kind: 'plot', x: { from: 0, to: 10 }, y: { from: -2, to: 2 }, curves: [{ y: 'x' }] });
    expect(d.yRange).toEqual([-2, 2]);
    expect(d.xTicks.map((t) => t.value)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(d.yTicks.map((t) => t.value)).toEqual([-2, -1, 0, 1, 2]);
    expect(plotData({ kind: 'plot', x: { from: 0, to: 1, step: 0.5 }, curves: [{ y: 'x' }] }).xTicks.map((t) => t.value)).toEqual([0, 0.5, 1]);
  });

  it('自動の目盛りは 4〜8 本', () => {
    for (const top of [0.003, 0.9, 1, 2.6, 7, 12, 45, 100, 3300]) {
      const d = plotData({ kind: 'plot', x: { from: 0, to: top }, curves: [{ y: 'x' }] });
      for (const ticks of [d.xTicks, d.yTicks]) {
        expect(ticks.length, `${top}`).toBeGreaterThanOrEqual(4);
        expect(ticks.length, `${top}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it('全部 0 なら ±1', () => {
    expect(plotData({ kind: 'plot', x: { from: 0, to: 1 }, curves: [{ y: '0*x' }] }).yRange).toEqual([-1, 1]);
  });

  it('π の札', () => {
    expect([0, 1, 2, 3, 4, -1, -2].map(piLabel)).toEqual(['0', 'π/2', 'π', '3π/2', '2π', '−π/2', '−π']);
  });
});
