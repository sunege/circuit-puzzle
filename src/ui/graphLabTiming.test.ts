import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { LAB_STAGE } from '../stages/lab';
import { getTarget } from '../stages/target';
import type { GraphInput } from './graph';
import { labTimingHeight, renderLabTimingGraph } from './graphLabTiming';
import type { ScopeLine } from './graphScope';
import { DEFAULT_LAB_VIEW, showBits, toggleHidden, zoomTime } from './labView';

// 子を覚える小さな偽の DOM(graphLanes.test と同じ)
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
    attrs: new Map(), children: [], clientWidth: 375, clientHeight: 300,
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
const withClass = (svg: FakeEl, cls: string): FakeEl[] => all(svg).filter((e) => (e.getAttribute('class') ?? '').split(' ').includes(cls));
const lines = (svg: FakeEl, cls: string): FakeEl[] => withClass(svg, cls).filter((e) => e.getAttribute('points') !== null);
const text = (e: FakeEl): string => e.children.join('');

const wire = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
/** 電池 9 V → 1 kΩ → 電流計 → 1 kΩ(OUT1 はその上)→ GND。 */
const board: BoardState = {
  parts: [
    { id: 'p1', type: 'battery', x: 0, y: 8, rot: 90, value: 9 },
    { id: 'p2', type: 'resistor', x: 4, y: 3, rot: 0, value: 1000 },
    { id: 'p3', type: 'ammeter', x: 6, y: 3, rot: 0 },
    { id: 'p4', type: 'resistor', x: 12, y: 3, rot: 90, value: 1000 },
  ],
  wires: [wire('w1', [0, 10], [0, 12]), wire('w2', [0, 8], [0, 3]), wire('w3', [0, 3], [4, 3]), wire('w4', [8, 3], [12, 3]), wire('w5', [12, 5], [12, 12])],
  markerOff: ['OUT2', 'OUT3'],
};
const ev = evaluateBoard(LAB_STAGE, board);
const ch = (c: 0 | 1, point: { x: number; y: number }): ScopeLine => ({ ch: c, evaluation: ev, point, hidden: false, toggle: () => {}, faded: false });
const pins = [ch(0, { x: 0, y: 3 }), ch(1, { x: 12, y: 3 })];
const draw = (over: Partial<GraphInput> = {}, height = 300) => {
  const svg = Object.assign(fakeEl(), { clientHeight: height });
  const input: GraphInput = { stage: LAB_STAGE, target: getTarget(LAB_STAGE), issues: [], measured: ev, trace: 'solid', board, labView: DEFAULT_LAB_VIEW, scopeLines: pins, ...over };
  return { svg, input, geometry: renderLabTimingGraph(svg as unknown as SVGSVGElement, input) };
};

describe('実験室のタイミングチャート(T387)', () => {
  it('測定点・電流計・CH が 1 段ずつ。電流は mA', () => {
    expect(ev.issues).toEqual([]);
    const { svg } = draw();
    expect(withClass(svg, 'g-tm-label').map(text)).toEqual(['OUT1', '電流1', 'CH1', 'CH2']);
    expect(withClass(svg, 'g-tick').map(text)).toEqual(expect.arrayContaining(['4.5 V', '4.5 mA', '9 V']));
    expect(lines(svg, 'g-out')).toHaveLength(2);
    expect(lines(svg, 'g-scope')).toHaveLength(2);
  });

  it('時刻の線の値は CH の分も出し、窓の両端の半列では端の値を返す', () => {
    const { geometry } = draw();
    expect(geometry.kind).toBe('timing');
    const reads = geometry.readouts ?? [];
    expect(reads.map((r) => r.cls)).toEqual(['probe-0', 'probe-1', 'ch-1', 'ch-2']);
    const at = (t: number) => reads.map((r) => geometry.valueAt?.(r.p ?? -1, t));
    for (const t of [0, 1, LAB_STAGE.durationS]) {
      expect(at(t).map((r) => r?.unit)).toEqual(['V', 'mA', 'V', 'V']);
      [4.5, 4.5, 9, 4.5].forEach((v, i) => expect(at(t)[i]?.value).toBeCloseTo(v, 1));
    }
    expect(geometry.valueAt?.(0, LAB_STAGE.durationS + 0.1)).toBeNull();
    expect(draw({}, 150).geometry.readouts).toBeUndefined(); // 段が低ければ値は出さない
  });

  it('隠した段は消えて残りが高くなり、paths は番号の順のまま(隠した段は空)', () => {
    const view = toggleHidden(DEFAULT_LAB_VIEW, 0);
    const { svg, geometry } = draw({ labView: view });
    expect(withClass(svg, 'g-tm-label').map(text)).toEqual(['電流1', 'CH1', 'CH2']);
    expect(geometry.paths).toHaveLength(2);
    expect(geometry.paths[0]).toHaveLength(0);
    expect(geometry.paths[1].length).toBeGreaterThan(0);
    expect(geometry.valueAt?.(0, 1)).toBeNull();
    const step = (g: typeof geometry) => (g.readouts?.[1].y ?? 0) - (g.readouts?.[0].y ?? 0);
    expect(step(geometry)).toBeGreaterThan(step(draw().geometry));
  });

  it('演出の間は OUT も CH も描かず、座標だけを返す。拡大していても全体', () => {
    const labView = zoomTime(DEFAULT_LAB_VIEW, 1, LAB_STAGE.durationS, 1);
    expect(draw({ labView }).geometry.win).not.toEqual({ t0: 0, t1: LAB_STAGE.durationS });
    const { svg, geometry } = draw({ trace: 'reserve', labView });
    expect(geometry.win).toEqual({ t0: 0, t1: LAB_STAGE.durationS });
    expect(lines(svg, 'g-out')).toHaveLength(0);
    expect(lines(svg, 'g-scope')).toHaveLength(0);
    expect(geometry.scopePaths?.map((p) => p.ch)).toEqual([1, 2]);
    expect(geometry.paths.every((p) => p.length === geometry.n * 2)).toBe(true);
    // CH2 の線は CH2 の段の中
    const ys = Array.from(geometry.scopePaths?.[1].xy ?? []).filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThan(geometry.box.y1 + ((geometry.box.y0 - geometry.box.y1) * 3) / 4);
  });

  it('「出力」の前は点線、盤を変えたあとは直前の出力を薄く重ねる', () => {
    const before = draw({ measured: null, live: ev });
    expect(lines(before.svg, 'g-out')).toHaveLength(0);
    expect(lines(before.svg, 'g-live')).toHaveLength(2);
    expect(before.geometry.paths).toEqual([]);
    const after = draw({ trace: 'ghost', live: ev });
    expect(lines(after.svg, 'ghost')).toHaveLength(2);
    expect(lines(after.svg, 'g-live')).toHaveLength(2);
    expect(lines(draw({ trace: 'ghost', live: ev, hideLive: true }).svg, 'g-live')).toHaveLength(0);
  });

  it('本体の高さは段の数で決まる', () => {
    const { input } = draw();
    const h = (n: number): number => 38 + 18 + 24 * n;
    expect(labTimingHeight(input, 375)).toEqual({ body: h(4), band: h(4) });
    expect(labTimingHeight({ ...input, scopeLines: [] }, 375)).toEqual({ body: h(2), band: h(2) });
    // 隠した段: 本体の高さは保ち、帯の中は出している段だけ
    expect(labTimingHeight({ ...input, labView: toggleHidden(DEFAULT_LAB_VIEW, 0), scopeLines: [{ ...pins[0], hidden: true }, pins[1]] }, 375)).toEqual({ body: h(4), band: h(2) });
  });
});

describe('タイミングチャートの 0・1(T388)', () => {
  const nums = (svg: FakeEl): string[] => withClass(svg, 'g-tm-num').map(text);
  const on = { ...DEFAULT_LAB_VIEW, bits: true };
  const gate = { ...board, parts: [...board.parts, { id: 'g1', type: 'gateNot' as const, x: 20, y: 0, rot: 0 as const }] };

  it('初めは論理の部品があるときだけ出し、押したあとは盤に関係なく押したほう', () => {
    expect(showBits(DEFAULT_LAB_VIEW, board)).toBe(false);
    expect(showBits(DEFAULT_LAB_VIEW, gate)).toBe(true);
    expect(showBits(on, board)).toBe(true);
    expect(showBits({ ...DEFAULT_LAB_VIEW, bits: false }, gate)).toBe(false);
    expect(nums(draw().svg)).toEqual([]);
  });

  it('電圧の段だけに数字を出し(電流の段には出さない)、範囲は 0〜5 V を含む', () => {
    const { svg } = draw({ labView: on });
    // OUT1 = 4.5 V、CH1 = 9 V、CH2 = 4.5 V
    expect(nums(svg)).toEqual(['1', '1', '1']);
    expect(withClass(svg, 'g-tick').map(text)).toContain('5 V');
  });

  it('演出の間は出さない', () => {
    expect(nums(draw({ labView: on, trace: 'reserve' }).svg)).toEqual([]);
  });

  it('盤を変えたあとは「いまの回路」から読み、隠していれば直前の出力', () => {
    const off = evaluateBoard(LAB_STAGE, { ...board, parts: board.parts.map((p) => (p.id === 'p1' ? { ...p, value: 1.5 } : p)) });
    const view = { ...on, bits: true };
    const after = draw({ labView: view, trace: 'ghost', live: off, scopeLines: [] });
    expect(nums(after.svg)).toEqual(['0']); // 0.75 V
    expect(nums(draw({ labView: view, trace: 'ghost', live: off, hideLive: true, scopeLines: [] }).svg)).toEqual(['1']);
  });
});
