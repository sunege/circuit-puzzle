import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withFixedParts } from '../board/model';
import { getStage } from '../stages';
import { evaluateBoard } from '../stages/evaluate';
import { getTarget } from '../stages/target';
import type { GraphInput } from './graph';
import { renderLaneGraph } from './graphLanes';

// 子を覚える小さな偽の DOM(graphTiming.test と同じ)
interface FakeEl {
  tagName: string;
  attrs: Map<string, string>;
  children: (FakeEl | string)[];
  clientWidth: number;
  clientHeight: number;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  addEventListener(): void;
  append(...c: (FakeEl | string)[]): void;
  replaceChildren(...c: (FakeEl | string)[]): void;
}
function fakeEl(tag: string): FakeEl {
  const el: FakeEl = {
    tagName: tag, attrs: new Map(), children: [], clientWidth: 375, clientHeight: 200,
    setAttribute: (k, v) => void el.attrs.set(k, v),
    getAttribute: (k) => el.attrs.get(k) ?? null,
    addEventListener: () => {},
    append: (...c) => void el.children.push(...c),
    replaceChildren: (...c) => void (el.children = [...c]),
  };
  return el;
}
beforeEach(() => vi.stubGlobal('document', { createElementNS: (_ns: string, tag: string) => fakeEl(tag) }));
afterEach(() => vi.unstubAllGlobals());

const all = (el: FakeEl): FakeEl[] => el.children.flatMap((c) => (typeof c === 'string' ? [] : [c, ...all(c)]));
const withClass = (svg: FakeEl, cls: string): FakeEl[] => all(svg).filter((e) => (e.getAttribute('class') ?? '').split(' ').includes(cls));
const num = (e: FakeEl, k: string): number => Number(e.getAttribute(k));


const stage = getStage(129);
const solved = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
const draw = (over: Partial<GraphInput> = {}, size?: { w: number; h: number }) => {
  const svg = fakeEl('svg');
  if (size) Object.assign(svg, { clientWidth: size.w, clientHeight: size.h });
  const geometry = renderLaneGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: solved, trace: 'solid', ...over });
  return { svg, geometry, frames: withClass(svg, 'g-frame').map((e) => ({ top: num(e, 'y'), bottom: num(e, 'y') + num(e, 'height') })) };
};
const lines = (svg: FakeEl, cls: string): FakeEl[] => withClass(svg, cls).filter((e) => e.tagName === 'polyline');
/** 縦軸の数字(枠の左にある目盛り)。 */
const yTicks = (svg: FakeEl): string[] => withClass(svg, 'g-tick').filter((e) => num(e, 'x') < 56).map((e) => e.children.join(''));
const ys = (xy: Float64Array): number[] => Array.from(xy).filter((_, i) => i % 2 === 1);

describe('renderLaneGraph', () => {
  it('段は上から OUT3・OUT2・OUT1。名前は測定点の色で、縦軸の数字は最大と最小だけ', () => {
    const { svg, frames } = draw();
    expect(frames).toHaveLength(3);
    const labels = withClass(svg, 'g-tm-label');
    expect(labels.map((e) => e.children.join(''))).toEqual(['OUT3', 'OUT2', 'OUT1']);
    expect(labels.map((e) => e.getAttribute('class'))).toEqual(['g-tm-label c-probe-2', 'g-tm-label c-probe-1', 'g-tm-label c-probe-0']);
    expect(yTicks(svg)).toEqual(['10', '-10', '10', '-10', '10', '-10']);
  });

  it('paths・valueAt は測定点の順で、線はそれぞれの段の中にある', () => {
    const { geometry, frames } = draw();
    expect(geometry.paths).toHaveLength(3);
    geometry.paths.forEach((xy, p) => {
      expect(xy.length).toBe(geometry.n * 2);
      const lane = frames[2 - p];
      expect(Math.min(...ys(xy))).toBeGreaterThanOrEqual(lane.top);
      expect(Math.max(...ys(xy))).toBeLessThanOrEqual(lane.bottom);
    });
    // 0.4 s の入力は 3.6 V: OUT1 だけが 9 V
    expect(geometry.valueAt?.(0, 0.4)?.value).toBeCloseTo(9, 0);
    expect(geometry.valueAt?.(1, 0.4)?.value).toBeCloseTo(-9, 0);
    expect(geometry.valueAt?.(2, 0.4)?.value).toBeCloseTo(-9, 0);
  });

  it('yAt・vAt は一番上の段、box は全段、xAt は枠の左右の端', () => {
    const { geometry, frames } = draw();
    expect(geometry.yAt(9)).toBeGreaterThan(frames[0].top);
    expect(geometry.yAt(-9)).toBeLessThan(frames[0].bottom);
    expect(geometry.vAt(geometry.yAt(3))).toBeCloseTo(3);
    expect(geometry.box).toMatchObject({ y1: frames[0].top, y0: frames[2].bottom });
    expect(geometry.xAt(0)).toBe(geometry.box.x0);
    expect(geometry.xAt(stage.durationS)).toBe(geometry.box.x1);
  });

  it('演出中は線を描かず paths を返す。盤を変えたあとは直前の出力だけで paths は空', () => {
    const reserve = draw({ trace: 'reserve' });
    expect(lines(reserve.svg, 'g-out')).toHaveLength(0);
    expect(reserve.geometry.paths.every((xy) => xy.length > 0)).toBe(true);
    expect(reserve.geometry.valueAt?.(0, 0.4)).toBeNull();
    const ghost = draw({ trace: 'ghost', live: solved });
    expect(lines(ghost.svg, 'g-prev')).toHaveLength(3);
    expect(lines(ghost.svg, 'g-live')).toHaveLength(3);
    expect(lines(ghost.svg, 'g-out')).toHaveLength(0);
    expect(ghost.geometry.paths).toHaveLength(0);
  });

  it('出力の前は目標と許容幅だけ。凡例で隠すと描かない', () => {
    const before = draw({ measured: null });
    expect(lines(before.svg, 'g-target')).toHaveLength(3);
    expect(withClass(before.svg, 'g-band').filter((e) => e.tagName === 'polygon')).toHaveLength(3);
    const hidden = draw({ targetView: { targetHidden: true, bandHidden: true, toggleTarget: () => {}, toggleBand: () => {} } });
    expect(lines(hidden.svg, 'g-target')).toHaveLength(0);
    expect(withClass(hidden.svg, 'g-band').filter((e) => e.tagName === 'polygon')).toHaveLength(0);
  });

  it('オシロの線は全段に描き、演出中は段ごとに返す', () => {
    const scopeLines = [{ ch: 0 as const, evaluation: solved, point: stage.markers[0], hidden: false, toggle: () => {}, faded: false }];
    expect(lines(draw({ scopeLines }).svg, 'g-scope')).toHaveLength(3);
    const { svg, geometry } = draw({ scopeLines, trace: 'reserve' });
    expect(lines(svg, 'g-scope')).toHaveLength(0);
    expect(geometry.scopePaths).toHaveLength(3);
  });

  it('帯の低い段では数字と値の読みを出さない', () => {
    expect(draw().geometry.readouts).toHaveLength(3);
    const low = draw({}, { w: 375, h: 98 });
    expect(low.geometry.readouts).toBeUndefined();
    expect(yTicks(low.svg)).toHaveLength(0);
    expect(withClass(low.svg, 'g-tm-label')).toHaveLength(3);
  });
});
