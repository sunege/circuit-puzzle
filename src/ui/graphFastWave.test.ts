import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENVELOPE_BINS } from '../judge/judge';
import { withFixedParts } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { getStage } from '../stages';
import { fastWaveStage } from '../stages/kitFixture';
import { getTarget } from '../stages/target';
import type { StageDef } from '../stages/types';
import { validateStage } from '../stages/validate';
import { renderGraph, type GraphInput } from './graph';
import type { EnvSeries } from './graphLab';
import { scopeTraces } from './graphScope';

// 子を覚える小さな偽の DOM(graphTiming.test と同じ)
interface FakeEl {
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
function fakeEl(): FakeEl {
  const el: FakeEl = {
    attrs: new Map(), children: [], clientWidth: 375, clientHeight: 180,
    setAttribute: (k, v) => void el.attrs.set(k, v),
    getAttribute: (k) => el.attrs.get(k) ?? null,
    addEventListener: () => {},
    append: (...c) => void el.children.push(...c),
    replaceChildren: (...c) => void (el.children = [...c]),
  };
  return el;
}
beforeEach(() => vi.stubGlobal('document', { createElementNS: () => fakeEl() }));
afterEach(() => vi.unstubAllGlobals());

const all = (el: FakeEl): FakeEl[] => el.children.flatMap((c) => (typeof c === 'string' ? [] : [c, ...all(c)]));
const points = (svg: FakeEl, cls: string): [number, number][] => {
  const line = all(svg).find((e) => (e.getAttribute('class') ?? '').split(' ').includes(cls) && e.getAttribute('points') !== null);
  return (line?.getAttribute('points') ?? '').split(' ').filter(Boolean).map((p) => p.split(',').map(Number) as [number, number]);
};

const evaluate = (stage: StageDef) => evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
const draw = (stage: StageDef, over: Partial<GraphInput> = {}) => {
  const svg = fakeEl();
  const geometry = renderGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: [], measured: evaluate(stage), trace: 'solid', ...over });
  return { svg, geometry };
};

describe('fastWave の面のグラフ(T307)', () => {
  const fast = fastWaveStage();
  const plain = fastWaveStage(false);

  it('出力の線は 200 列の最小〜最大の縦の線の束になる(目標の線は 200 点のまま)', () => {
    const { svg, geometry } = draw(fast);
    expect(geometry.n).toBe(ENVELOPE_BINS * 2);
    expect(geometry.paths[0]).toHaveLength(ENVELOPE_BINS * 4);
    const out = points(svg, 'g-out');
    // 1 kHz の 0.2 s を 200 列にすると、どの列も 1 周期が入る = 列ごとに上下の 2 点
    expect(out.length).toBeGreaterThan(ENVELOPE_BINS * 1.9);
    expect(out[10][0]).toBeCloseTo(out[11][0]);
    expect(Math.abs(out[10][1] - out[11][1])).toBeGreaterThan(30);
    expect(points(svg, 'g-target')).toHaveLength(ENVELOPE_BINS);
    expect(geometry.valueAt?.(0, 0.1)).toBeNull();
  });

  it('付けない面は今の 200 点の線のまま', () => {
    const { svg, geometry } = draw(plain);
    expect(geometry.n).toBe(200);
    expect(geometry.paths[0]).toHaveLength(400);
    expect(points(svg, 'g-out')).toHaveLength(200);
    expect(geometry.valueAt?.(0, 0.1)).not.toBeNull();
  });

  it('直前の出力・試し・オシロの線も縦の線の束になる', () => {
    const ev = evaluate(fast);
    const scopeLines = [{ ch: 0 as const, evaluation: ev, point: fast.markers[0], hidden: false, toggle: () => {}, faded: false }];
    const { svg } = draw(fast, { trace: 'ghost', live: ev, scopeLines });
    for (const cls of ['g-prev', 'g-live', 'g-scope']) expect(points(svg, cls).length, cls).toBeGreaterThan(ENVELOPE_BINS * 1.9);
  });

  it('オシロの点列は EnvSeries(min・max)。付けない面は values だけ', () => {
    const ev = evaluate(fast);
    const line = { ch: 0 as const, evaluation: ev, point: fast.markers[0], hidden: false, toggle: () => {}, faded: false };
    const win = { t0: 0, t1: fast.durationS };
    const series = scopeTraces([line], win, 200, ENVELOPE_BINS)[0].series as EnvSeries;
    expect(series.max).toHaveLength(ENVELOPE_BINS);
    expect(series.max[5] - series.min[5]).toBeGreaterThan(3);
    expect('min' in scopeTraces([line], win, 200)[0].series).toBe(false);
  });
});

describe('validateStage の fastWave', () => {
  it('waveform の面だけに付けられる', () => {
    expect(fastWaveStage().fastWave).toBe(true);
    const ripple = getStage(9);
    expect(ripple.judge.type).toBe('ripple');
    expect(() => validateStage({ ...structuredClone(ripple), fastWave: true })).toThrow('waveform の面だけ');
  });

  it('true 以外・自作の問題・単元は拒否', () => {
    const base = structuredClone(getStage(56));
    expect(() => validateStage({ ...base, fastWave: false })).toThrow('省略か true');
    expect(() => validateStage({ ...base, id: 0, custom: true, kit: undefined, fastWave: true })).toThrow('付けられません');
    expect(() => validateStage({ ...base, id: 800, lesson: true, kit: undefined, fastWave: true })).toThrow('付けられません');
  });
});
