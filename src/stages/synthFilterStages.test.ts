// シンセサイザーの面 95〜97(T229): 想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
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
const board = (st: Stage, parts: PlacedPart[], wires: Wire[]): BoardState => withFixedParts(st.fixedParts, { parts, wires }, st.fixedWires);
const solution = (st: Stage): BoardState => withFixedParts(st.fixedParts, st.reference, st.fixedWires);
const errorOf = (st: Stage, b: BoardState): number => {
  const ev = evaluateBoard(st, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const passes = (st: Stage, b: BoardState): boolean => evaluateBoard(st, b).judge?.passed === true;
const checkSolution = (st: Stage): void => {
  const ev = evaluateBoard(st, solution(st));
  expect(ev.issues).toEqual([]);
  expect(ev.burned).toEqual([]);
  expect(ev.judge?.error).toBe(0);
  expect(ev.judge?.passed).toBe(true);
};

describe('面 95 こもった音', () => {
  const st = getStage(95);
  const rc = (r: number, c: number): BoardState =>
    board(
      st,
      [
        { id: 'p1', type: 'resistor', x: 3, y: 6, rot: 0, value: r },
        { id: 'p2', type: 'capacitor', x: 9, y: 6, rot: 90, value: c },
      ],
      st.reference.wires,
    );
  it('定義: waveform・fromS 0.012・0.10・precision 0.08、刻み 1e-5、方形波 ±5 V、抵抗 1・コンデンサ 1', () => {
    expect(st.judge).toEqual({ type: 'waveform', fromS: 0.012, tolerance: 0.1, precision: 0.08 });
    expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([0.024, 1e-5, true, 5]);
    expect(st.limits).toEqual({ resistor: 1, capacitor: 1 });
    expect(st.debut).toEqual({ 'resistor:4700': 1, 'capacitor:1e-7': 1 });
    expect(st.fixedParts).toHaveLength(1);
    expect(st.fixedParts[0].params).toEqual({ amplitude: 5, hz: 250, wave: 'square' });
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(4.7 kΩ と 0.1 µF)は誤差 0 で合格', () => checkSolution(st));
  it('通らない: 10 kΩ(0.169)・2.2 kΩ(0.150)・1 kΩ(0.246)・1 µF(0.337)・0.22 µF と 4.7 kΩ(0.176)・抵抗だけ(0.353)', () => {
    const cases: [number, number, number][] = [[10000, 1e-7, 0.169], [2200, 1e-7, 0.15], [1000, 1e-7, 0.246], [4700, 1e-6, 0.337], [4700, 2.2e-7, 0.176]];
    for (const [r, c, e] of cases) {
      expect(errorOf(st, rc(r, c))).toBeCloseTo(e, 2);
      expect(passes(st, rc(r, c))).toBe(false);
    }
    const onlyR = board(st, [{ id: 'p1', type: 'resistor', x: 3, y: 6, rot: 0, value: 4700 }], st.reference.wires.slice(0, 3));
    expect(errorOf(st, onlyR)).toBeCloseTo(0.353, 2);
  });
  it('合格: 3.3 kΩ(0.077)・6.8 kΩ(0.086)・2.2 kΩ と 0.22 µF(0.007)', () => {
    expect(errorOf(st, rc(3300, 1e-7))).toBeCloseTo(0.077, 2);
    expect(errorOf(st, rc(6800, 1e-7))).toBeCloseTo(0.086, 2);
    expect(errorOf(st, rc(2200, 2.2e-7))).toBeCloseTo(0.007, 2);
    for (const [r, c] of [[3300, 1e-7], [6800, 1e-7], [2200, 2.2e-7]]) expect(passes(st, rc(r, c))).toBe(true);
  });
});

describe('面 96 クセを付ける(レゾナンス)', () => {
  const st = getStage(96);
  const tuned = (setting: number): BoardState => ({ parts: st.reference.parts.map((p) => (p.type === 'pot' ? { ...p, setting } : p)), wires: st.reference.wires });
  it('定義: waveform・fromS 0.012・0.08、刻み 1e-5、方形波 ±1 V、サレン・キーは固定、コンデンサ 1・可変抵抗 1', () => {
    expect(st.judge).toEqual({ type: 'waveform', fromS: 0.012, tolerance: 0.08, precision: 0.08 });
    expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([0.024, 1e-5, true, 9]);
    expect(st.limits).toEqual({ capacitor: 1, pot: 1 });
    expect(st.debut).toEqual({ 'capacitor:1e-7': 1, 'pot:10000': 1 });
    expect(st.fixedParts.find((p) => p.type === 'acSource')?.params).toEqual({ amplitude: 1, hz: 250, wave: 'square' });
    expect(st.fixedParts.filter((p) => p.type === 'resistor').map((p) => p.value)).toEqual([2200, 2200, 10000, 10000]);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(つまみ 0.8)は誤差 0 で合格', () => checkSolution(st));
  it('通らない: 0.5(0.120)・0.65(0.081)・0.95(0.093)。0.7〜0.9 は合格(0.061〜0.069)', () => {
    for (const [s, e] of [[0.5, 0.12], [0.65, 0.081], [0.95, 0.093]] as const) {
      expect(errorOf(st, tuned(s))).toBeCloseTo(e, 2);
      expect(passes(st, tuned(s))).toBe(false);
    }
    expect(errorOf(st, tuned(0.7))).toBeCloseTo(0.061, 2);
    expect(errorOf(st, tuned(0.9))).toBeCloseTo(0.069, 2);
    for (const s of [0.7, 0.8, 0.9]) expect(passes(st, tuned(s))).toBe(true);
  });
  it('通らない: 1 つ目のコンデンサを GND へ(0.221)・1 つ目なし(0.204)', () => {
    const pot = st.reference.parts.filter((p) => p.type === 'pot');
    const potWires = st.reference.wires.slice(4);
    const toGnd = board(st, [{ id: 'p1', type: 'capacitor', x: 10, y: 6, rot: 90, value: 1e-7 }, ...pot], [w('x2', [10, 8], [10, 12]), ...potWires]);
    expect(errorOf(st, toGnd)).toBeCloseTo(0.221, 2);
    expect(passes(st, toGnd)).toBe(false);
    const none = board(st, pot, potWires);
    expect(errorOf(st, none)).toBeCloseTo(0.204, 2);
    expect(passes(st, none)).toBe(false);
  });
});

describe('面 97 ボス: 隠れた音を取り出す', () => {
  const st = getStage(97);
  const series = (r: number, l: number, c: number): BoardState =>
    board(
      st,
      [
        { id: 'p1', type: 'capacitor', x: 3, y: 6, rot: 0, value: c },
        { id: 'p2', type: 'inductor', x: 5, y: 6, rot: 0, value: l },
        { id: 'p3', type: 'resistor', x: 9, y: 6, rot: 90, value: r },
      ],
      st.reference.wires,
    );
  it('定義: waveform・fromS 0.012・0.15、方形波 ±5 V だけ固定、部品の制限なし', () => {
    expect(st.judge).toEqual({ type: 'waveform', fromS: 0.012, tolerance: 0.15, precision: 0.08 });
    expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([0.024, 1e-5, true, 5]);
    expect(st.limits).toBeUndefined();
    expect(st.fixedParts).toHaveLength(1);
    expect(st.fixedParts[0].params).toEqual({ amplitude: 5, hz: 250, wave: 'square' });
    expect(st.debut).toEqual({ 'resistor:470': 1, 'capacitor:1e-7': 1, 'inductor:0.47': 1 });
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(0.1 µF → 0.47 H → OUT → 470 Ω → GND)は誤差 0 で合格', () => checkSolution(st));
  it('通らない: 1.5 kΩ(0.185)・2.2 kΩ(0.291)・コイル 1 H(0.235)・0.22 H(0.260)', () => {
    const cases: [number, number, number][] = [[1500, 0.47, 0.185], [2200, 0.47, 0.291], [470, 1, 0.235], [470, 0.22, 0.26]];
    for (const [r, l, e] of cases) {
      expect(errorOf(st, series(r, l, 1e-7))).toBeCloseTo(e, 2);
      expect(passes(st, series(r, l, 1e-7))).toBe(false);
    }
  });
  it('通らない: 95 の想定解を写す(0.811)', () => {
    const copy = board(
      st,
      [
        { id: 'p1', type: 'resistor', x: 3, y: 6, rot: 0, value: 4700 },
        { id: 'p2', type: 'capacitor', x: 9, y: 6, rot: 90, value: 1e-7 },
      ],
      [w('x1', [1, 8], [1, 6]), w('x2', [1, 6], [3, 6]), w('x3', [5, 6], [9, 6]), w('x4', [9, 8], [9, 10])],
    );
    expect(errorOf(st, copy)).toBeCloseTo(0.811, 2);
  });
  it('合格: 抵抗 150 Ω(0.104)〜1 kΩ(0.101)、0.33 H と 0.15 µF(0.049)、LC の並列 + 10 kΩ(0)', () => {
    expect(errorOf(st, series(150, 0.47, 1e-7))).toBeCloseTo(0.104, 2);
    expect(errorOf(st, series(1000, 0.47, 1e-7))).toBeCloseTo(0.101, 2);
    expect(errorOf(st, series(470, 0.33, 1.5e-7))).toBeCloseTo(0.049, 2);
    for (const [r, l, c] of [[150, 0.47, 1e-7], [1000, 0.47, 1e-7], [470, 0.33, 1.5e-7]]) expect(passes(st, series(r, l, c))).toBe(true);
    // 0.47 H と 0.1 µF の並列を OUT と GND の間に置き、信号源から 10 kΩ
    const parallel = board(
      st,
      [
        { id: 'p1', type: 'resistor', x: 3, y: 6, rot: 0, value: 10000 },
        { id: 'p2', type: 'inductor', x: 8, y: 4, rot: 0, value: 0.47 },
        { id: 'p3', type: 'capacitor', x: 9, y: 6, rot: 90, value: 1e-7 },
      ],
      [w('x1', [1, 8], [1, 6]), w('x2', [1, 6], [3, 6]), w('x3', [5, 6], [9, 6]), w('x4', [9, 8], [9, 10]), w('x5', [9, 6], [9, 4]), w('x6', [9, 4], [8, 4]), w('x7', [10, 4], [11, 4]), w('x8', [11, 4], [11, 10])],
    );
    expect(errorOf(st, parallel)).toBeCloseTo(0, 2);
    expect(passes(st, parallel)).toBe(true);
  });
});
