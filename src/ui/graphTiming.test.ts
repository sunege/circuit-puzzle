import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withFixedParts } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { getStage } from '../stages';
import { getTarget } from '../stages/target';
import type { StageDef } from '../stages/types';
import { renderGraph, type GraphInput } from './graph';
import { renderTimingGraph } from './graphTiming';

// 子を覚える小さな偽の DOM(graphIv.test と同じ)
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
    tagName: tag, attrs: new Map(), children: [], clientWidth: 375, clientHeight: 180,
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

const draw = (stage: StageDef, measured: boolean, trace: GraphInput['trace'] = 'solid') => {
  const svg = fakeEl('svg');
  const ev = measured ? evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires)) : null;
  const geometry = renderTimingGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: ev, trace });
  return { svg, geometry };
};

describe('renderTimingGraph', () => {
  it('面 68: 段 4 つ × 行 4 = 数字 16、読む時刻の三角 4、時間軸の左右が枠の端', () => {
    const stage = getStage(68);
    const { svg, geometry } = draw(stage, true);
    expect(withClass(svg, 'g-tm-cell')).toHaveLength(16);
    expect(withClass(svg, 'g-tm-at')).toHaveLength(4);
    expect(withClass(svg, 'g-tm-label')).toHaveLength(4);
    expect(withClass(svg, 'g-tm-note')).toHaveLength(1);
    expect(geometry.xAt(0)).toBe(geometry.box.x0);
    expect(geometry.xAt(stage.durationS)).toBe(geometry.box.x1);
    expect(geometry.paths).toHaveLength(1);
    expect(geometry.paths[0].length).toBe(geometry.n * 2);
    expect(geometry.box.y1).toBeLessThan(geometry.box.y0);
    // 1 つおきの帯 2 本・区切りの点線 3 本・期待の点線(凡例の見本を除く)1 本
    expect(withClass(svg, 'g-tm-band')).toHaveLength(2);
    expect(withClass(svg, 'g-tm-sep')).toHaveLength(3);
    expect(withClass(svg, 'g-tm-expect').filter((e) => e.tagName === 'polyline')).toHaveLength(1);
  });

  it('面 71: 段 7 つ × 行 8 = 数字 56。段は 22 px 以上で、出力の段の線が paths になる', () => {
    const stage = getStage(71);
    const { svg, geometry } = draw(stage, true);
    expect(withClass(svg, 'g-tm-cell')).toHaveLength(56);
    expect(withClass(svg, 'g-tm-at')).toHaveLength(8);
    expect(geometry.paths).toHaveLength(2);
    expect((geometry.box.y0 - geometry.box.y1) / 7).toBeGreaterThanOrEqual(22);
  });

  it('ピン 2 本の面 71: 段 9 つで数字 72、段は 22 px 以上。出力の前でも線と数字を薄くせずに出し、演出中は札だけ', () => {
    const stage = getStage(71);
    const evaluation = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
    const points = [stage.markers[0], stage.markers[1]];
    const lines = ([0, 1] as const).map((ch) => ({ ch, evaluation, point: points[ch], hidden: false, toggle: () => {}, faded: false }));
    const render = (trace: GraphInput['trace'], measured: boolean, faded = false) => {
      const svg = fakeEl('svg');
      const geometry = renderTimingGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: measured ? evaluation : null, trace, scopeLines: lines.map((l) => ({ ...l, faded })) });
      return { svg, geometry };
    };
    const solid = render('solid', true);
    expect(withClass(solid.svg, 'g-tm-label').map((e) => e.children.join(''))).toEqual(['A', 'B', 'C', 'CH1', 'CH2', 'S', 'S', 'Cout', 'Cout']);
    expect(withClass(solid.svg, 'g-tm-cell')).toHaveLength(72);
    expect((solid.geometry.box.y0 - solid.geometry.box.y1) / 9).toBeGreaterThanOrEqual(22);
    expect(solid.geometry.paths).toHaveLength(2);

    const early = render('ghost', false); // 出力の前は trace が ghost
    const pins = withClass(early.svg, 'g-tm-pin');
    expect(pins.map((e) => e.getAttribute('class'))).toEqual(['g-tm-pin', 'g-tm-pin']);
    for (const g of pins) expect([withClass(g, 'g-tm-line').length, withClass(g, 'g-tm-cell').length]).toEqual([1, 8]);
    expect(withClass(render('ghost', false, true).svg, 'faded')).toHaveLength(2);

    const sweep = render('reserve', true);
    expect(withClass(sweep.svg, 'g-tm-label')).toHaveLength(9);
    for (const g of withClass(sweep.svg, 'g-tm-pin')) expect(g.children).toHaveLength(0); // 線は演出(scope.ts)が左から描く
    expect(sweep.geometry.scopePaths?.map((p) => [p.ch, p.cls, p.xy.length])).toEqual([[1, 'g-tm-line c-ch1', 800], [2, 'g-tm-line c-ch2', 800]]);
    expect(solid.geometry.scopePaths).toBeUndefined();
  });

  it('「波形」の演出中(reserve)は、オシロの線を描かずに座標を返し、軸と凡例は描き終えたグラフと同じ', () => {
    const stage = getStage(68);
    const evaluation = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
    const render = (trace: 'reserve' | 'solid', hidden = false) => {
      const scopeLines = ([0, 1] as const).map((ch) => ({ ch, evaluation, point: stage.markers[ch + 1], hidden: hidden && ch === 0, toggle: () => {}, faded: false }));
      const svg = fakeEl('svg');
      const geometry = renderGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: evaluation, trace, scopeLines });
      return { svg, geometry, legend: all(withClass(svg, 'g-legend')[0]).filter((e) => e.tagName === 'text').map((e) => e.children.join('')) };
    };
    const sweep = render('reserve');
    const solid = render('solid');
    const lines = (svg: typeof solid.svg) => withClass(svg, 'g-scope').filter((e) => e.tagName === 'polyline'); // 凡例の見本は line
    expect(lines(sweep.svg)).toHaveLength(0);
    expect(lines(solid.svg)).toHaveLength(2);
    expect(sweep.legend).toEqual(solid.legend);
    expect(sweep.geometry.yRange).toEqual(solid.geometry.yRange);
    expect(sweep.geometry.scopePaths?.map((p) => p.cls)).toEqual(['g-scope ch-1', 'g-scope ch-2']);
    // 演出が最後まで描いた線は、描き終えたグラフの線と同じ点の列
    const last = lines(solid.svg)[1].getAttribute('points')?.split(' ') ?? [];
    const xy = sweep.geometry.scopePaths?.[1].xy ?? new Float64Array(0);
    expect(xy).toHaveLength(last.length * 2);
    expect(`${xy[0].toFixed(1)},${xy[1].toFixed(1)}`).toBe(last[0]);
    // 凡例で隠したチャンネルは演出でも描かない
    expect(render('reserve', true).geometry.scopePaths?.map((p) => p.ch)).toEqual([2]);
  });

  it('「波形」にピン 2 本を重ねた凡例は、切り替えボタンの幅を空けて折り返す', () => {
    const stage = getStage(68);
    const evaluation = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
    const scopeLines = ([0, 1] as const).map((ch) => ({ ch, evaluation, point: stage.markers[ch + 1], hidden: false, toggle: () => {}, faded: false }));
    const svg = fakeEl('svg');
    renderGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: evaluation, trace: 'solid', scopeLines, legendReserve: 130 });
    const texts = all(withClass(svg, 'g-legend')[0]).filter((e) => e.tagName === 'text');
    expect(texts.map((e) => e.children.join(''))).toEqual(['目標', '出力', 'オシロ1', 'オシロ2']);
    expect(new Set(texts.map((e) => num(e, 'y'))).size).toBe(2);
    for (const e of texts.filter((t) => num(t, 'y') === 8)) expect(num(e, 'x') + 30).toBeLessThanOrEqual(375 - 130);
  });

  it('目標の段は、出力の前・演出中・出力のあと・盤を変えたあとのどれでも、薄くせずに同じ数字と点線を出す', () => {
    for (const [measured, trace] of [[false, 'ghost'], [true, 'reserve'], [true, 'solid'], [true, 'ghost']] as const) {
      const { svg } = draw(getStage(68), measured, trace);
      const [want] = withClass(svg, 'g-tm-want');
      expect(withClass(want, 'g-tm-num').map((e) => e.children.join(''))).toEqual(['0', '1', '1', '0']);
      expect(withClass(want, 'g-tm-expect')).toHaveLength(1);
      for (const g of withClass(svg, 'g-tm-data')) expect(withClass(g, 'g-tm-want')).toHaveLength(0);
    }
  });

  it('出力の前: 出力の段は数字も線もなく、paths は空', () => {
    const { svg, geometry } = draw(getStage(68), false);
    expect(withClass(svg, 'kind-out')).toHaveLength(0);
    expect(withClass(svg, 'g-out')).toHaveLength(0);
    expect(geometry.paths).toHaveLength(1);
    expect(geometry.paths[0]).toHaveLength(0);
    expect(geometry.valueAt?.(0, 0.5)).toBeNull();
  });

  it('演出中(reserve)は出力の線も数字も出さない。paths はある', () => {
    const { svg, geometry } = draw(getStage(68), true, 'reserve');
    expect(withClass(svg, 'g-out').filter((e) => e.tagName === 'polyline')).toHaveLength(0);
    expect(withClass(svg, 'kind-out')).toHaveLength(0);
    expect(geometry.paths[0].length).toBeGreaterThan(0);
  });

  it('盤を変えたあと(ghost)は薄くして、paths は空', () => {
    const { svg, geometry } = draw(getStage(68), true, 'ghost');
    expect(withClass(svg, 'g-tm-data')[0].getAttribute('class')).toContain('ghost');
    expect(geometry.paths[0]).toHaveLength(0);
  });

  it('上線の名前(面 69)は文字から合成文字を除き、線を足す', () => {
    const { svg } = draw(getStage(69), false);
    expect(withClass(svg, 'g-tm-over')).toHaveLength(4); // S̄・R̄・Q̄ の目標・Q̄
    for (const e of withClass(svg, 'g-tm-label')) expect(e.children.join('')).not.toContain('̄');
  });

  it('yAt と vAt は最初の出力の段の 0〜5 V で、互いに逆', () => {
    const { geometry } = draw(getStage(68), true);
    expect(geometry.yAt(0)).toBeGreaterThan(geometry.yAt(5));
    expect(geometry.vAt(geometry.yAt(3.2))).toBeCloseTo(3.2, 6);
    expect(num(withClass(draw(getStage(68), true).svg, 'g-frame')[0], 'x')).toBe(geometry.box.x0);
  });
});
