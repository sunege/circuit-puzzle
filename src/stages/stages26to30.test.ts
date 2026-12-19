// 面 26〜30(T54): 想定解の合格・仕様値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { removeWire, withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { getTarget } from './target';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);

const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

const withValue = (board: BoardState, id: string, value: number): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id === id ? { ...p, value } : p)),
});

/** 固定部品 + parts + wires の盤面 */
const build = (stage: StageDef, parts: PlacedPart[], wires: Wire[]): BoardState => withFixedParts(stage.fixedParts, { parts, wires });

const notPassed = (stage: StageDef, board: BoardState): number => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
  expect(ev.judge?.short).toBe(false);
  return ev.judge?.error ?? Infinity;
};

const range = (s: ArrayLike<number>): { min: number; max: number } => ({ min: Math.min(...Array.from(s)), max: Math.max(...Array.from(s)) });

/** 0 V をまたいで切り替わった回数 */
const flips = (s: ArrayLike<number>): number => Array.from(s).filter((v, i, a) => i > 0 && a[i - 1]! < 0 !== v < 0).length;

describe('面 26〜30 の想定解', () => {
  for (const id of [26, 27, 28, 29, 30]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ・ショートなし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.sim?.spark).toBeNull();
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('面 26〜30 は部品セットの面で、練習の面 26 だけ debut を持つ', () => {
    expect([26, 27, 28, 29, 30].map((id) => getStage(id).kit !== undefined && getStage(id).limits === undefined)).toEqual([true, true, true, true, true]);
    expect(getStage(26).kit).toEqual({ opamp: { count: 1 }, resistor: { count: 3, values: [1000, 2000, 4700] } });
    expect(getStage(26).debut).toEqual({ opamp: 1 });
  });

  it('面 30 は 15×13 の盤で、プローブは OUT1・OUT2 の 2 本', () => {
    const stage = getStage(30);
    expect(stage.board).toEqual({ cols: 15, rows: 13 });
    expect(stage.probes.map((p) => p.label)).toEqual(['OUT1', 'OUT2']);
    expect(stage.fixedParts).toEqual([]);
  });

  it('参照コスト: 面 26 = 70、27 = 75、28 = 95、29 = 70、30 = 165', () => {
    expect([26, 27, 28, 29, 30].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([70, 75, 95, 70, 165]);
  });
});

describe('面 26〜30 の仕様値', () => {
  it('面 26: OUT は ±3 V', () => {
    const { min, max } = range(getTarget(getStage(26)).samples[0]);
    expect(max).toBeCloseTo(3, 2);
    expect(min).toBeCloseTo(-3, 2);
  });

  it('面 27: OUT は −(2·入力 1 + 入力 2)で、およそ ±2.5 V', () => {
    const s = getTarget(getStage(27)).samples[0];
    const { min, max } = range(s);
    expect(max).toBeCloseTo(2.5, 1);
    expect(min).toBeCloseTo(-2.5, 1);
    // t = 0.625 s(i = 124 付近): 入力 1 = sin(5π/2) = 1、入力 2 = +0.5 → −2.5 V
    const i = Math.round((0.625 / 1) * 199);
    expect(s[i]).toBeCloseTo(-2.5, 1);
  });

  it('面 28: 0 V から下がって上がる三角波(0〜−2.5 V)', () => {
    const s = getTarget(getStage(28)).samples[0];
    const { min, max } = range(s);
    expect(max).toBeLessThanOrEqual(0.01);
    expect(max).toBeGreaterThan(-0.05);
    expect(min).toBeCloseTo(-2.5, 1);
    expect(s[0]).toBeCloseTo(0, 1);
    expect(s[10]).toBeLessThan(s[5]);
  });

  it('面 29: OUT は ±9 V の方形波で、1 秒に 3 回だけ切り替わる', () => {
    const s = getTarget(getStage(29)).samples[0];
    expect(flips(s)).toBe(3);
    const { min, max } = range(s);
    expect(max).toBeCloseTo(9, 2);
    expect(min).toBeCloseTo(-9, 2);
  });

  it('面 30: 約 2.27 Hz(周期 0.44 s)、OUT1 の振れ幅 約 18 V、OUT2 の振れ幅 約 9 V', () => {
    const osc = getTarget(getStage(30)).oscillation ?? [];
    expect(osc).toHaveLength(2);
    for (const o of osc) expect(1 / o.hz).toBeCloseTo(0.44, 2);
    expect(osc[0].pp).toBeCloseTo(18, 1);
    expect(osc[1].pp).toBeCloseTo(9, 1);
  });
});

describe('面 26〜30 の通らないこと', () => {
  it('面 26: 2 kΩ と 1 kΩ を入れ替えた回路(1.5 倍)は passed でない', () => {
    const stage = getStage(26);
    const swapped = withValue(withValue(solution(stage), 'p2', 1000), 'p3', 2000);
    expect(notPassed(stage, swapped)).toBeGreaterThan(0.1);
  });

  it('面 27: 入力 1 の抵抗を 20 kΩ にした回路(1 倍ずつ)は passed でない', () => {
    const stage = getStage(27);
    expect(notPassed(stage, withValue(solution(stage), 'p2', 20000))).toBeGreaterThan(0.1);
  });

  it('面 28: 面 12 のような RC だけは passed でない', () => {
    const stage = withoutKit(getStage(28)); // 部品セットにない値も確かめるので、部品セットを外す
    for (const [ohms, farads] of [[10000, 1e-5], [20000, 1e-5], [10000, 1e-4]]) {
      // 入力 → 抵抗 → OUT、OUT → コンデンサ → GND
      const rc = build(
        stage,
        [
          { id: 'p1', type: 'resistor', x: 3, y: 5, rot: 0, value: ohms },
          { id: 'p2', type: 'capacitor', x: 9, y: 7, rot: 90, value: farads },
        ],
        [wire('w1', [2, 10], [2, 5]), wire('w2', [2, 5], [3, 5]), wire('w3', [5, 5], [9, 5]), wire('w4', [9, 5], [9, 7]), wire('w5', [9, 9], [9, 12]), wire('w6', [9, 6], [11, 6])],
      );
      expect(notPassed(stage, rc), `${ohms} Ω・${farads} F`).toBeGreaterThan(0.5);
    }
  });

  it('面 29: 比較器だけ(入力を + へ直結、− は GND)は 9 回切り替わり、passed でない', () => {
    const stage = getStage(29);
    const comparator = build(
      stage,
      [{ id: 'p1', type: 'opamp', x: 7, y: 5, rot: 0 }],
      [wire('w1', [3, 10], [3, 6]), wire('w2', [3, 6], [7, 6]), wire('w3', [10, 5], [11, 5]), wire('w4', [7, 4], [1, 4]), wire('w5', [1, 4], [1, 12])],
    );
    expect(notPassed(stage, comparator)).toBeGreaterThan(0.3);
    const { sim, probes } = evaluateBoard(stage, comparator);
    expect(flips(readProbe(sim!, probes[0]!))).toBe(9);
  });

  it('面 29: 戻す側を 100 kΩ にした回路(切り替わる高さ ±0.9 V)は passed でない', () => {
    const stage = getStage(29);
    expect(notPassed(stage, withValue(solution(stage), 'p3', 100000))).toBeGreaterThan(0.2);
  });

  it('面 30: 22 µF を 10 µF にした回路(周期が約半分)は passed でない', () => {
    const stage = getStage(30);
    const fast = withValue(solution(stage), 'p6', 1e-5);
    expect(notPassed(stage, fast)).toBeGreaterThan(0.5);
    const hz = evaluateBoard(stage, fast).judge?.oscillation?.[0].hz ?? NaN;
    expect(hz / (getTarget(stage).oscillation?.[0].hz ?? NaN)).toBeGreaterThan(2);
  });

  it('面 30: 積分とシュミットトリガを輪にしていない回路(OUT2 から戻さない)は発振せず passed でない', () => {
    const stage = getStage(30);
    // w12 = OUT2 から 10 kΩ(シュミットトリガの + へ)へ戻す配線
    expect(notPassed(stage, removeWire(solution(stage), 'w12'))).toBe(1);
  });
});
