import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addPart, addWire } from '../board/model';
import type { BoardState, PartType } from '../board/model';
import { DEFAULT_TRACER_PARAMS } from '../board/tracer';
import { evaluateBoard } from '../stages/evaluate';
import { LAB_STAGE } from '../stages/lab';
import { getTarget } from '../stages/target';
import type { GraphInput } from './graph';
import { IV_POINTS, renderIvGraph, thinCurve } from './graphIv';
import { DEFAULT_LAB_VIEW, effectiveMode, modeOnTracerChange } from './labView';

// 子を覚える小さな偽の DOM(fakeSvgDoc は append で何も覚えないので、ここだけ木を持つ)
interface FakeEl {
  tagName: string;
  attrs: Map<string, string>;
  children: (FakeEl | string)[];
  clientWidth: number;
  clientHeight: number;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  append(...c: (FakeEl | string)[]): void;
  replaceChildren(...c: (FakeEl | string)[]): void;
}

function fakeEl(tag: string): FakeEl {
  const el: FakeEl = {
    tagName: tag,
    attrs: new Map(),
    children: [],
    clientWidth: 360,
    clientHeight: 200,
    setAttribute: (k, v) => void el.attrs.set(k, v),
    getAttribute: (k) => el.attrs.get(k) ?? null,
    append: (...c) => void el.children.push(...c),
    replaceChildren: (...c) => void (el.children = [...c]),
  };
  return el;
}

beforeEach(() => vi.stubGlobal('document', { createElementNS: (_ns: string, tag: string) => fakeEl(tag) }));
afterEach(() => vi.unstubAllGlobals());

const all = (el: FakeEl): FakeEl[] => el.children.flatMap((c) => (typeof c === 'string' ? [] : [c, ...all(c)]));
const withClass = (svg: FakeEl, cls: string): FakeEl[] => all(svg).filter((e) => (e.getAttribute('class') ?? '').split(' ').includes(cls));
const textOf = (el: FakeEl): string => el.children.filter((c): c is string => typeof c === 'string').join('');

const GND_Y = LAB_STAGE.ground.y;

/** トレーサー (4,3) の + (7,2) に素子 type を置き、素子のもう片方を GND の行へつなぐ */
function tracerBoard(type: PartType, mode: 'two' | 'npn'): BoardState {
  let b = addPart({ parts: [], wires: [] }, { type: 'tracer', x: 4, y: 3, tracer: { ...DEFAULT_TRACER_PARAMS, mode } });
  b = addPart(b, { type, x: 7, y: 2 });
  return addWire(b, { x: 9, y: 2 }, { x: 9, y: GND_Y });
}

function inputOf(type: PartType, mode: 'two' | 'npn'): { svg: FakeEl; input: GraphInput } {
  const stage = LAB_STAGE;
  const measured = evaluateBoard(stage, tracerBoard(type, mode));
  expect(measured.issues).toEqual([]);
  const svg = fakeEl('svg');
  return { svg, input: { stage, target: getTarget(stage), issues: [], measured, trace: 'solid' } };
}

describe('effectiveMode(I-V。T293)', () => {
  const v = { ...DEFAULT_LAB_VIEW, mode: 'iv' as const };
  it('トレーサーがあれば I-V のまま、なければ波形', () => {
    expect(effectiveMode(v, 2, 1, 1)).toBe('iv');
    expect(effectiveMode(v, 2, 1, 0)).toBe('wave');
  });
});

describe('modeOnTracerChange(自動の切り替え。T293)', () => {
  it('トレーサーが 0 → 1 個になったら I-V にする', () => {
    expect(modeOnTracerChange(DEFAULT_LAB_VIEW, 0, 1).mode).toBe('iv');
    expect(modeOnTracerChange({ ...DEFAULT_LAB_VIEW, mode: 'xy' }, 0, 1).mode).toBe('iv');
  });
  it('すでにあるとき・なくなったとき・ないままのときは変えない(同じ参照)', () => {
    for (const [a, b] of [[1, 1], [1, 0], [0, 0]]) expect(modeOnTracerChange(DEFAULT_LAB_VIEW, a, b)).toBe(DEFAULT_LAB_VIEW);
  });
});

describe('thinCurve', () => {
  it('1000 点まで間引く(最初と最後は残す)。電流は mA', () => {
    const n = 5000;
    const v = Float64Array.from({ length: n }, (_, i) => i);
    const i = Float64Array.from({ length: n }, () => 0.002);
    const pts = thinCurve({ baseAmps: null, v, i });
    expect(pts).toHaveLength(IV_POINTS);
    expect(pts[0]).toEqual([0, 2]);
    expect(pts[IV_POINTS - 1][0]).toBe(n - 1);
  });
});

describe('renderIvGraph(T293)', () => {
  it('2 端子(ダイオード): 線が 1 本(.g-out probe-0)で札はない。軸の名前と 0 の線がある', () => {
    const { svg, input } = inputOf('diode', 'two');
    const geom = renderIvGraph(svg as unknown as SVGSVGElement, input);
    expect(withClass(svg, 'g-out').filter((e) => e.tagName === 'polyline')).toHaveLength(1);
    expect(withClass(svg, 'probe-0')).toHaveLength(1);
    expect(withClass(svg, 'g-iv')).toHaveLength(0);
    expect(withClass(svg, 'g-iv-tag')).toHaveLength(0);
    expect(withClass(svg, 'g-unit').map(textOf)).toEqual(['電圧 [V]', '電流 [mA]']);
    expect(withClass(svg, 'g-zero').length).toBeGreaterThanOrEqual(2); // 縦と横
    expect(geom.kind).toBe('iv');
    expect(geom.paths).toHaveLength(1); // 演出の輝点が走る線(測った線 1 本)
    expect(geom.n).toBe(geom.paths[0].length / 2);
    expect(geom.pathClasses).toEqual(['']);
    expect(geom.yRange?.lo).toBeLessThan(0); // 逆向きの電流(負)も入る
  });

  it('トランジスタ: .g-iv が 5 本で step-0〜4、札が「10 µA」〜「50 µA」、縦の目盛りの最小が 0', () => {
    const { svg, input } = inputOf('resistor', 'npn');
    const geom = renderIvGraph(svg as unknown as SVGSVGElement, input);
    const lines = withClass(svg, 'g-iv');
    expect(lines).toHaveLength(5);
    expect(lines.map((l) => (l.getAttribute('class') ?? '').match(/step-(\d)/)?.[1])).toEqual(['0', '1', '2', '3', '4']);
    expect(withClass(svg, 'g-iv-tag').map(textOf)).toEqual(['10 µA', '20 µA', '30 µA', '40 µA', '50 µA']);
    expect(geom.yRange?.lo).toBe(0);
    expect(geom.paths).toHaveLength(5);
    expect(geom.pathClasses).toEqual(['g-iv step-0', 'g-iv step-1', 'g-iv step-2', 'g-iv step-3', 'g-iv step-4']);
    for (const xy of geom.paths) {
      for (let k = 0; k < xy.length / 2; k++) {
        expect(xy[k * 2 + 1]).toBeGreaterThanOrEqual(geom.box.y1); // y は枠に収まる
        expect(xy[k * 2 + 1]).toBeLessThanOrEqual(geom.box.y0);
      }
    }
    const yTicks = withClass(svg, 'g-tick').filter((t) => t.getAttribute('text-anchor') === 'end').map((t) => Number(textOf(t)));
    expect(Math.min(...yTicks)).toBe(0);
  });

  it('演出の予約(reserve)では線も札も描かず、軸は同じで、輝点が走る paths だけ返す', () => {
    const solid = inputOf('resistor', 'npn');
    const g1 = renderIvGraph(solid.svg as unknown as SVGSVGElement, solid.input);
    const { svg, input } = inputOf('resistor', 'npn');
    const g2 = renderIvGraph(svg as unknown as SVGSVGElement, { ...input, trace: 'reserve' });
    expect(withClass(svg, 'g-iv')).toHaveLength(0);
    expect(withClass(svg, 'g-iv-tag')).toHaveLength(0);
    expect(g2.paths).toHaveLength(5);
    expect(g2.yRange).toEqual(g1.yRange);
    expect(Array.from(g2.paths[0])).toEqual(Array.from(g1.paths[0]));
  });

  it('札は枠の外へはみ出さない(右に入らなければ枠の内側の左へ寄せる)', () => {
    const { svg, input } = inputOf('resistor', 'npn');
    const geom = renderIvGraph(svg as unknown as SVGSVGElement, input);
    for (const tag of withClass(svg, 'g-iv-tag')) {
      const x = Number(tag.getAttribute('x'));
      expect(x).toBeLessThanOrEqual(geom.box.x1);
      expect(x).toBeGreaterThan(geom.box.x0);
    }
  });

  it('評価がない・issues があるときは枠と文だけ(線も札もない)', () => {
    const svg = fakeEl('svg');
    const stage = LAB_STAGE;
    renderIvGraph(svg as unknown as SVGSVGElement, { stage, target: getTarget(stage), issues: ['トレーサーは 1 個までです'], measured: null, trace: 'solid' });
    expect(withClass(svg, 'g-frame')).toHaveLength(1);
    expect(withClass(svg, 'g-issue').map(textOf)).toEqual(['トレーサーは 1 個までです']);
    expect(withClass(svg, 'g-out')).toHaveLength(0);
    expect(withClass(svg, 'g-iv-tag')).toHaveLength(0);
  });
});
