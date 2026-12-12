import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardState } from '../board/model';
import { addPart, addWire } from '../board/model';
import type { PenParams } from '../board/pen';
import { evaluateBoard } from '../stages/evaluate';
import { LAB_STAGE } from '../stages/lab';
import { getTarget } from '../stages/target';
import { renderXyGraph, xyPoints } from './graphXy';
import { DEFAULT_LAB_VIEW, effectiveMode, modeOnPenChange, XY_HALVES, zoomXyHalf } from './labView';

// 子を覚える小さな偽の DOM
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

const wire = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

/** 信号源(三角波 9 V・0.5 Hz)→ 1 kΩ → 電流計 → ダイオード → GND。OUT1 はダイオードの上。 */
function board(): BoardState {
  return {
    parts: [
      { id: 'p1', type: 'acSource', x: 0, y: 8, rot: 90, params: { wave: 'triangle', amplitude: 9, hz: 0.5 } },
      { id: 'p2', type: 'resistor', x: 4, y: 3, rot: 0, value: 1000 },
      { id: 'p3', type: 'ammeter', x: 6, y: 3, rot: 0 },
      { id: 'p4', type: 'diode', x: 12, y: 3, rot: 90 },
    ],
    wires: [wire('w1', [0, 10], [0, 12]), wire('w2', [0, 8], [0, 3]), wire('w3', [0, 3], [4, 3]), wire('w4', [8, 3], [12, 3]), wire('w5', [12, 5], [12, 12])],
    markerOff: ['OUT2', 'OUT3'],
  };
}

describe('電圧 1 つ + 電流計の XY(T294)', () => {
  const measured = evaluateBoard(LAB_STAGE, board());

  it('盤は電圧 1 つ + 電流 1 つで評価される', () => {
    expect(measured.issues).toEqual([]);
    expect(measured.probes.map((p) => p.kind)).toEqual(['voltage', 'current']);
    expect(measured.probeLabels).toEqual(['OUT1', '電流1']);
  });

  it('縦の軸は mA、いちばん右の点がおよそ (0.782 V, 8.22 mA)', () => {
    const svg = fakeEl('svg');
    const geom = renderXyGraph(svg as unknown as SVGSVGElement, { stage: LAB_STAGE, target: getTarget(LAB_STAGE), issues: [], measured, trace: 'solid' });
    expect(withClass(svg, 'g-unit').map(textOf)).toEqual(['OUT1 [V]', '電流1 [mA]']);
    const poly = withClass(svg, 'g-out').find((e) => e.tagName === 'polyline');
    expect(poly).toBeDefined();
    expect(geom.kind).toBe('xy');
    // 描いた点の画面座標から値へ戻す代わりに、目盛りの数字(縦は 0〜8 以上の mA)を確かめる
    const yTicks = withClass(svg, 'g-tick').filter((t) => t.getAttribute('text-anchor') === 'end').map((t) => Number(textOf(t)));
    expect(Math.max(...yTicks)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...yTicks)).toBeLessThan(20); // A のままなら 0.01 程度。mA なら 8〜10
  });

  it('いちばん右の点は (0.782 V, 8.22 mA)(±1 %)', () => {
    const sim = measured.sim;
    expect(sim).not.toBeNull();
    const svg = fakeEl('svg');
    const geom = renderXyGraph(svg as unknown as SVGSVGElement, { stage: LAB_STAGE, target: getTarget(LAB_STAGE), issues: [], measured, trace: 'solid' });
    // 画面座標 → 値: 目盛りの数字と位置から線形に戻す
    const ticks = (anchor: string, pos: 'x' | 'y') =>
      withClass(svg, 'g-tick')
        .filter((t) => t.getAttribute('text-anchor') === anchor)
        .map((t) => ({ v: Number(textOf(t)), at: Number(t.getAttribute(pos)) }));
    const xt = ticks('middle', 'x');
    const yt = ticks('end', 'y');
    const lin = (t: { v: number; at: number }[]) => {
      const a = t[0];
      const b = t[t.length - 1];
      return (at: number): number => a.v + ((at - a.at) * (b.v - a.v)) / (b.at - a.at);
    };
    const toX = lin(xt);
    const toY = lin(yt);
    const xy = geom.paths[0];
    let best = 0;
    for (let i = 1; i < xy.length / 2; i++) if (xy[i * 2] > xy[best * 2]) best = i;
    expect(toX(xy[best * 2])).toBeCloseTo(0.782, 1);
    expect(Math.abs(toX(xy[best * 2]) / 0.782 - 1)).toBeLessThan(0.01);
    expect(Math.abs(toY(xy[best * 2 + 1]) / 8.22 - 1)).toBeLessThan(0.01);
  });

  it('effectiveMode: 電圧 1・電流 1 で xy が保たれる。電流計がなければ波形', () => {
    const v = { ...DEFAULT_LAB_VIEW, mode: 'xy' as const };
    expect(effectiveMode(v, 1, 1, 1, 1)).toBe('xy');
    expect(effectiveMode(v, 1, 1, 1, 0)).toBe('wave');
    expect(effectiveMode(v, 2, 1, 1, 0)).toBe('xy');
    expect(effectiveMode(v, 0, 1, 1, 2)).toBe('wave');
  });
});

describe('modeOnPenChange・xyHalf(T299)', () => {
  it('ペンが 0 → 1 個で mode xy・xySquare true。1 → 1・1 → 0 は同じ参照', () => {
    const v = modeOnPenChange(DEFAULT_LAB_VIEW, 0, 1);
    expect(v.mode).toBe('xy');
    expect(v.xySquare).toBe(true);
    expect(modeOnPenChange(v, 1, 1)).toBe(v);
    expect(modeOnPenChange(DEFAULT_LAB_VIEW, 1, 0)).toBe(DEFAULT_LAB_VIEW);
    expect(modeOnPenChange(DEFAULT_LAB_VIEW, 1, 1)).toBe(DEFAULT_LAB_VIEW);
  });

  it('xyHalf は 5 段: 6 から ＋ で 3・1.5(それ以上は変わらない)、− で 12・24(それ以上は変わらない)', () => {
    expect(XY_HALVES).toEqual([1.5, 3, 6, 12, 24]);
    expect(DEFAULT_LAB_VIEW.xySquare).toBe(false);
    expect(DEFAULT_LAB_VIEW.xyHalf).toBe(6);
    const up1 = zoomXyHalf(DEFAULT_LAB_VIEW, 1);
    const up2 = zoomXyHalf(up1, 1);
    expect([up1.xyHalf, up2.xyHalf]).toEqual([3, 1.5]);
    expect(zoomXyHalf(up2, 1)).toBe(up2);
    const dn1 = zoomXyHalf(DEFAULT_LAB_VIEW, -1);
    const dn2 = zoomXyHalf(dn1, -1);
    expect([dn1.xyHalf, dn2.xyHalf]).toEqual([12, 24]);
    expect(zoomXyHalf(dn2, -1)).toBe(dn2);
  });

  it('XY の点の数: ペンがなければ 1000、あれば max(1000, 500 × 周)', () => {
    expect([xyPoints(null), xyPoints(1), xyPoints(2), xyPoints(4), xyPoints(8)]).toEqual([1000, 1000, 1000, 2000, 4000]);
  });
});

describe('縦横をそろえた XY とペンの絵(T299)', () => {
  const OUT1 = LAB_STAGE.markers.find((m) => m.label === 'OUT1') ?? { x: 0, y: 0 };
  const OUT2 = LAB_STAGE.markers.find((m) => m.label === 'OUT2') ?? { x: 0, y: 0 };
  /** 正方形 (±3, ±3) をなぞるペン。X を OUT1、Y を OUT2 へ */
  function penBoard(): BoardState {
    const pen: PenParams = { points: [[-3, -3], [3, -3], [3, 3], [-3, 3]], loops: 2 };
    let b = addPart({ parts: [], wires: [] }, { type: 'pen', x: 4, y: 8, pen });
    b = addWire(b, { x: 7, y: 7 }, { x: OUT1.x, y: OUT1.y });
    return addWire(b, { x: 7, y: 9 }, { x: OUT2.x, y: OUT2.y });
  }
  const measured = evaluateBoard(LAB_STAGE, penBoard());
  const render = (labView = { ...DEFAULT_LAB_VIEW, mode: 'xy' as const, xySquare: true }, ev = measured) => {
    const svg = fakeEl('svg');
    const geom = renderXyGraph(svg as unknown as SVGSVGElement, { stage: LAB_STAGE, target: getTarget(LAB_STAGE), issues: [], measured: ev, trace: 'solid', labView });
    return { svg, geom };
  };

  it('評価はペンの絵と周を持つ', () => {
    expect(measured.issues).toEqual([]);
    expect(measured.penPicture).toHaveLength(4);
    expect(measured.penLoops).toBe(2);
  });

  it('枠は正方形で、横 0 V・縦 0 V の線が枠の真ん中', () => {
    const { svg, geom } = render();
    const frame = withClass(svg, 'g-frame')[0];
    const n = (k: string): number => Number(frame.getAttribute(k));
    expect(n('width')).toBeCloseTo(n('height'), 6);
    expect(geom.box).toEqual({ x0: n('x'), x1: n('x') + n('width'), y0: n('y') + n('height'), y1: n('y') });
    const hz = withClass(svg, 'g-zero').find((e) => e.getAttribute('class') === 'g-zero');
    const vz = withClass(svg, 'g-zero').find((e) => e.getAttribute('class') === 'g-zero v');
    expect(Number(hz?.getAttribute('y1'))).toBeCloseTo(n('y') + n('height') / 2, 6);
    expect(Number(vz?.getAttribute('x1'))).toBeCloseTo(n('x') + n('width') / 2, 6);
    // 横の真ん中(360 幅のグラフ)
    expect(n('x') + n('width') / 2).toBeCloseTo((42 + 346) / 2, 6);
  });

  it('h = 6 で ±3 の線の端は、枠の中心から一辺の 3/12 の位置。h = 3 なら枠の端', () => {
    const { geom } = render();
    const { x0, x1, y0, y1 } = geom.box ?? { x0: 0, x1: 1, y0: 1, y1: 0 };
    const side = x1 - x0;
    const xy = geom.paths[0];
    const xs = Array.from({ length: xy.length / 2 }, (_, i) => xy[i * 2]);
    const ys = Array.from({ length: xy.length / 2 }, (_, i) => xy[i * 2 + 1]);
    expect(Math.abs(Math.max(...xs) - ((x0 + x1) / 2 + (side * 3) / 12))).toBeLessThan(1.5);
    expect(Math.abs(Math.min(...xs) - ((x0 + x1) / 2 - (side * 3) / 12))).toBeLessThan(1.5);
    expect(Math.abs(Math.min(...ys) - ((y0 + y1) / 2 - (side * 3) / 12))).toBeLessThan(1.5);
    const half3 = render({ ...DEFAULT_LAB_VIEW, mode: 'xy', xySquare: true, xyHalf: 1.5 }).geom.paths[0];
    expect(Math.max(...Array.from({ length: half3.length / 2 }, (_, i) => half3[i * 2]))).toBeCloseTo(x1, 6); // はみ出す線は枠の端に収める
  });

  it('ペンの絵 .g-xy-pen が 1 本(閉じた折れ線)と注。オフなら出さない', () => {
    const { svg } = render();
    const pen = withClass(svg, 'g-xy-pen');
    expect(pen).toHaveLength(1);
    expect((pen[0].getAttribute('points') ?? '').split(' ')).toHaveLength(5);
    expect(withClass(svg, 'g-xy-pen-note').map(textOf)).toEqual(['灰色 = ペンの絵']);
    const off = render({ ...DEFAULT_LAB_VIEW, mode: 'xy', xySquare: false });
    expect(withClass(off.svg, 'g-xy-pen')).toHaveLength(0);
    expect(withClass(off.svg, 'g-xy-pen-note')).toHaveLength(0);
  });

  it('縦横をそろえて電流計の軸は mA のまま(1 mA = 1 V の長さ)・ペンがなければ絵は出ない', () => {
    const cur = evaluateBoard(LAB_STAGE, board());
    const { svg } = render({ ...DEFAULT_LAB_VIEW, mode: 'xy', xySquare: true }, cur);
    expect(withClass(svg, 'g-unit').map(textOf)).toEqual(['OUT1 [V]', '電流1 [mA]']);
    expect(withClass(svg, 'g-xy-pen')).toHaveLength(0);
  });
});
