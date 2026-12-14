import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plotData, piLabel } from '../learn/plot';
import type { PlotFigure } from '../learn/types';
import { plotFigureEl, plotFrame, plotSegments, xTickLabels } from './learnPlot';

const TWO_PI = 6.2832;
const sinCos: PlotFigure = {
  kind: 'plot',
  x: { from: 0, to: TWO_PI, pi: true, label: 'θ' },
  curves: [
    { y: 'sin(x)', label: 'sin θ' },
    { y: 'cos(x)', label: 'cos θ', dash: true },
  ],
  marks: [{ x: 1.5708, y: 1, text: '山' }],
};

const frameOf = (fig: PlotFigure) => plotFrame(fig, plotData(fig));

describe('plotFrame', () => {
  it('x = 0〜2π の図では x = π が枠の横の真ん中', () => {
    const { px, plot } = frameOf(sinCos);
    expect(px(Math.PI)).toBeCloseTo((plot.x0 + plot.x1) / 2, 2);
  });
  it('y の範囲が −1〜1 なら y = 0 の線は枠の縦の真ん中', () => {
    const { zeroY, plot } = frameOf({ ...sinCos, y: { from: -1, to: 1 } });
    expect(zeroY).toBeCloseTo((plot.y0 + plot.y1) / 2);
  });
  it('0 が範囲の外なら座標軸の線はない', () => {
    const f = frameOf({ kind: 'plot', x: { from: 1, to: 2 }, y: { from: 1, to: 3 }, curves: [{ y: 'x' }] });
    expect(f.zeroX).toBeNull();
    expect(f.zeroY).toBeNull();
  });
  it('x の 0 の線は、範囲の中の 0 の位置', () => {
    const f = frameOf({ kind: 'plot', x: { from: -1, to: 3 }, curves: [{ y: 'x' }] });
    expect(f.zeroX).toBeCloseTo(f.plot.x0 + (f.plot.x1 - f.plot.x0) / 4);
  });
});

describe('plotSegments', () => {
  it('null のところで線を分ける', () => {
    const same = { px: (x: number) => x, py: (y: number) => y };
    const segs = plotSegments([0, 1, 2, 3, 4], [1, 1, null, 2, 2], same);
    expect(segs.map((s) => s.map((p) => p.x))).toEqual([
      [0, 1],
      [3, 4],
    ]);
  });
});

describe('xTickLabels', () => {
  it('0〜2π は π/2 ごとの札を全部書く', () => {
    expect(xTickLabels(plotData(sinCos).xTicks, frameOf(sinCos)).map((t) => t.label)).toEqual([0, 1, 2, 3, 4].map(piLabel));
  });
  it('−2π〜2π は重なるので 1 本おき(0 は残る)', () => {
    const fig: PlotFigure = { kind: 'plot', x: { from: -TWO_PI, to: TWO_PI, pi: true }, curves: [{ y: 'sin(x)' }] };
    expect(xTickLabels(plotData(fig).xTicks, frameOf(fig)).map((t) => t.label)).toEqual([-4, -2, 0, 2, 4].map(piLabel));
  });
});

// 子と属性を覚えるだけの偽の DOM
interface FakeEl {
  tagName: string;
  attrs: Map<string, string>;
  children: (FakeEl | string)[];
  setAttribute(k: string, v: string): void;
  append(...c: (FakeEl | string)[]): void;
}

function fakeEl(tag: string): FakeEl {
  const el: FakeEl = {
    tagName: tag,
    attrs: new Map(),
    children: [],
    setAttribute: (k, v) => void el.attrs.set(k, v),
    append: (...c) => void el.children.push(...c),
  };
  return el;
}

const all = (el: FakeEl): FakeEl[] => [el, ...el.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))];
const withClass = (el: FakeEl, cls: string): FakeEl[] => all(el).filter((e) => (e.attrs.get('class') ?? '').split(' ').includes(cls));
const build = (fig: PlotFigure): FakeEl => plotFigureEl(fig) as unknown as FakeEl;

describe('plotFigureEl', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl, createElementNS: (_ns: string, tag: string) => fakeEl(tag) }));
  afterEach(() => vi.unstubAllGlobals());

  it('曲線 2 本で path が 2 本、dash の曲線は dash のクラス、凡例は 2 つ', () => {
    const fig = build(sinCos);
    const lines = withClass(fig, 'pl-line');
    expect(lines.map((l) => l.attrs.get('class'))).toEqual(['pl-line c0', 'pl-line c1 dash']);
    expect(withClass(fig, 'wave-sample').map((e) => e.attrs.get('class'))).toEqual(['wave-sample c0', 'wave-sample c1 dash']);
  });
  it('読み上げは曲線の名前と印の文', () => {
    const svg = withClass(build(sinCos), 'plot-svg')[0]!;
    expect(svg.attrs.get('role')).toBe('img');
    expect(svg.attrs.get('aria-label')).toBe('関数のグラフ: sin θ、cos θ、山');
  });
  it('label のない曲線は凡例に出さない', () => {
    const fig = build({ kind: 'plot', x: { from: 0, to: 1 }, curves: [{ y: 'x' }] });
    expect(withClass(fig, 'wave-legend')).toEqual([]);
    expect(withClass(fig, 'plot-svg')[0]!.attrs.get('aria-label')).toBe('関数のグラフ');
  });
  it('図ごとに違う clipPath の id を使う', () => {
    const idOf = (): string | undefined => all(build(sinCos)).find((e) => e.tagName === 'clipPath')?.attrs.get('id');
    expect(idOf()).not.toBe(idOf());
  });
});
