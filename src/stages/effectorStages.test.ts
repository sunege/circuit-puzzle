// エフェクターの面(T248): 面 105 ブースター・106 ファズ・107 オーバードライブ・108 トーンの想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';

type Stage = ReturnType<typeof getStage>;

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const solution = (st: Stage): BoardState => withFixedParts(st.fixedParts, st.reference, st.fixedWires);
const errorOf = (st: Stage, b: BoardState): number => {
  const ev = evaluateBoard(st, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const passes = (st: Stage, b: BoardState): boolean => evaluateBoard(st, b).judge?.passed === true;
/** 想定解の部品・配線を、部品の差し替え・配線の追加と削除で変えて組む。 */
function variant(st: Stage, o: { value?: Record<string, number>; drop?: string[]; dropWires?: string[]; parts?: PlacedPart[]; wires?: Wire[] }): BoardState {
  const parts = st.reference.parts.filter((p) => !(o.drop ?? []).includes(p.id)).map((p) => (o.value && p.id in o.value ? { ...p, value: o.value[p.id] } : p));
  const wires = st.reference.wires.filter((x) => !(o.dropWires ?? []).includes(x.id));
  return withFixedParts(st.fixedParts, { parts: [...parts, ...(o.parts ?? [])], wires: [...wires, ...(o.wires ?? [])] }, st.fixedWires);
}
const d = (id: string, x: number, y: number, rot: 0 | 90 | 180 | 270): PlacedPart => ({ id, type: 'diode', x, y, rot });
const sound = (st: Stage): void => {
  expect([st.durationS, st.dtS, st.sound, st.markers.length]).toEqual([1.2, 4e-5, true, 1]);
  expect(st.fixedParts[0].params).toEqual({ amplitude: 1, hz: 440, wave: 'pluck' });
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
};
const solves = (st: Stage): void => {
  const ev = evaluateBoard(st, solution(st));
  expect(ev.issues).toEqual([]);
  expect(ev.burned).toEqual([]);
  expect(ev.judge?.error).toBe(0);
  expect(ev.judge?.passed).toBe(true);
};
/** 値の違う盤が (誤差, 合否) になる。 */
function cases(st: Stage, list: [number, Parameters<typeof variant>[1], boolean][]): void {
  for (const [e, o, ok] of list) {
    const b = variant(st, o);
    expect(errorOf(st, b)).toBeCloseTo(e, 2);
    expect(passes(st, b)).toBe(ok);
  }
}

describe('面 105 ブースター', () => {
  const st = getStage(105);
  it('定義と想定解(誤差 0)', () => {
    sound(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.015, precision: 0.004 });
    expect(st.soundScaleV).toBe(5);
    expect(st.limits).toEqual({ opamp: 1, resistor: 2 });
    solves(st);
  });
  it('通らない: ×2・×4・1 kΩ 2 本(既定の値のまま)・増幅なし', () => {
    cases(st, [
      [0.0296, { value: { p2: 10000 } }, false],
      [0.0296, { value: { p2: 30000 } }, false],
      [0.0296, { value: { p2: 1000, p3: 1000 } }, false],
    ]);
    const direct = variant(st, { drop: ['p1', 'p2', 'p3'], dropWires: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9'], wires: [w('z1', [4, 10], [4, 7]), w('z2', [4, 7], [12, 7])] });
    expect(errorOf(st, direct)).toBeCloseTo(0.0591, 2);
    expect(passes(st, direct)).toBe(false);
  });
  it('合格: 2 k・1 k / 22 k・10 k / 18 k・10 k / ×2.5 / 24 k・10 k', () => {
    cases(st, [
      [0, { value: { p2: 2000, p3: 1000 } }, true],
      [0.0059, { value: { p2: 22000 } }, true],
      [0.0059, { value: { p2: 18000 } }, true],
      [0.0148, { value: { p2: 15000 } }, true],
      [0.0118, { value: { p2: 24000 } }, true],
    ]);
  });
});

describe('面 106 ファズ', () => {
  const st = getStage(106);
  it('定義と想定解(誤差 0)', () => {
    sound(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.03 });
    expect(st.soundScaleV).toBe(1);
    expect(st.limits).toEqual({ resistor: 1, diode: 2 });
    solves(st);
  });
  it('通らない: ダイオード 1 本・なし・100 Ω・ダイオードを 1 本ずつ向かい合わせに 2 本直列', () => {
    cases(st, [
      [0.9635, { drop: ['p6'], dropWires: ['w13'] }, false],
      [1.3607, { drop: ['p5', 'p6'], dropWires: ['w12', 'w13'] }, false],
      [0.1109, { value: { p4: 100 } }, false],
    ]);
    // 107 の形(帰還の 100 kΩ にダイオード 2 本を並べ、A を OUT へ)
    const like107 = variant(st, {
      drop: ['p4', 'p5', 'p6'],
      dropWires: ['w10', 'w11', 'w12', 'w13'],
      parts: [d('q1', 6, 3, 0), d('q2', 8, 2, 180)],
      wires: [w('z1', [10, 7], [14, 7]), w('z2', [6, 5], [6, 3]), w('z3', [8, 5], [8, 3]), w('z4', [6, 3], [6, 2]), w('z5', [8, 3], [8, 2])],
    });
    expect(errorOf(st, like107)).toBeCloseTo(0.167, 2);
    expect(passes(st, like107)).toBe(false);
  });
  it('合格: 10 kΩ・470 Ω', () => {
    cases(st, [
      [0.0122, { value: { p4: 10000 } }, true],
      [0.015, { value: { p4: 470 } }, true],
    ]);
  });
});

describe('面 107 オーバードライブ', () => {
  const st = getStage(107);
  it('定義と想定解(誤差 0)', () => {
    sound(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.03 });
    expect(st.soundScaleV).toBe(2.5);
    expect(st.limits).toEqual({ diode: 2 });
    solves(st);
  });
  it('通らない: ダイオード 1 本・なし', () => {
    cases(st, [
      [0.29, { drop: ['p5'], dropWires: ['w14'] }, false],
      [0.41, { drop: ['p4', 'p5'], dropWires: ['w11', 'w12', 'w13', 'w14'] }, false],
    ]);
    // 106 の形(OUT = A のまま、OUT と GND の間にダイオード 2 本。107 には抵抗がないのでチケットの 0.057(1 kΩ つき)でなく、出力に直接つなぐ 0.401)
    const like106 = variant(st, {
      drop: ['p4', 'p5'],
      dropWires: ['w11', 'w12', 'w13', 'w14'],
      parts: [d('q1', 14, 10, 90), d('q2', 16, 12, 270)],
      wires: [w('z1', [14, 7], [14, 10]), w('z2', [14, 10], [16, 10])],
    });
    expect(errorOf(st, like106)).toBeCloseTo(0.401, 2);
    expect(passes(st, like106)).toBe(false);
  });
});

describe('面 108 トーン', () => {
  const st = getStage(108);
  it('定義と想定解(誤差 0)', () => {
    sound(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.015, precision: 0.004 });
    expect(st.soundScaleV).toBe(1);
    expect(st.limits).toEqual({ resistor: 1, capacitor: 1 });
    solves(st);
  });
  it('通らない: 1 kΩ・4.7 kΩ・10 kΩ・0.22 µF・トーンなし', () => {
    cases(st, [
      [0.0181, { value: { p1: 1000 } }, false],
      [0.0497, { value: { p1: 4700 } }, false],
      [0.122, { value: { p1: 10000 } }, false],
      [0.059, { value: { p2: 2.2e-7 } }, false],
    ]);
    // ハイパス(0.1 µF を F → OUT、2.2 kΩ を OUT → GND)
    const high = variant(st, {
      value: { p1: 1e-7 },
      drop: ['p1', 'p2'],
      dropWires: ['w1', 'w2', 'w3'],
      parts: [
        { id: 'q1', type: 'capacitor', x: 14, y: 7, rot: 0, value: 1e-7 },
        { id: 'q2', type: 'resistor', x: 16, y: 10, rot: 90, value: 2200 },
      ],
      wires: [w('z1', [13, 7], [14, 7]), w('z2', [16, 7], [17, 7]), w('z3', [16, 7], [16, 10])],
    });
    expect(errorOf(st, high)).toBeCloseTo(0.0917, 2);
    expect(passes(st, high)).toBe(false);
    // コンデンサだけ(F の前の 1 kΩ とでローパス)
    const capOnly = variant(st, { drop: ['p1'], dropWires: ['w1'], wires: [w('z1', [13, 7], [16, 7])] });
    expect(errorOf(st, capOnly)).toBeCloseTo(0.0279, 2);
    expect(passes(st, capOnly)).toBe(false);
    const bare = variant(st, { drop: ['p1', 'p2'], dropWires: ['w2', 'w3'], wires: [w('z1', [13, 7], [17, 7])] });
    expect(errorOf(st, bare)).toBeCloseTo(0.0317, 2);
    expect(passes(st, bare)).toBe(false);
  });
  it('合格: 2 kΩ・2.4 kΩ', () => {
    cases(st, [
      [0.0034, { value: { p1: 2000 } }, true],
      [0.0036, { value: { p1: 2400 } }, true],
    ]);
  });
});
