// 面 21〜25(T53): 想定解の合格・仕様値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { removePart, removeWire, withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { getTarget } from './target';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);

const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

const addWires = (board: BoardState, ...wires: Wire[]): BoardState => ({ ...board, wires: [...board.wires, ...wires] });

const mapPart = (board: BoardState, id: string, f: (p: PlacedPart) => PlacedPart): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id === id ? f(p) : p)),
});

const withValue = (board: BoardState, id: string, value: number): BoardState => mapPart(board, id, (p) => ({ ...p, value }));

const notPassed = (stage: StageDef, board: BoardState): number => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
  expect(ev.judge?.short).toBe(false);
  return ev.judge?.error ?? Infinity;
};

describe('面 21〜25 の想定解', () => {
  for (const id of [21, 22, 23, 24, 25]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ・ショートなし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.sim?.spark).toBeNull();
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('面 21〜25 は部品セットの面で、練習の面 21〜23 だけ debut を持つ', () => {
    expect([21, 22, 23, 24, 25].map((id) => getStage(id).kit !== undefined && getStage(id).limits === undefined)).toEqual([true, true, true, true, true]);
    expect(getStage(21).kit).toEqual({ led: { count: 1 }, resistor: { count: 2, values: [680, 2200] } });
    expect(getStage(22).kit).toEqual({ zener: { count: 2, values: [3.3, 5.1] }, resistor: { count: 1, values: [470] } });
    expect(getStage(23).kit?.transistor).toEqual({ count: 1, types: ['npn'] });
    expect(getStage(21).debut).toEqual({ led: 1 });
    expect(getStage(22).debut).toEqual({ 'zener:5.1': 1 });
    expect(getStage(23).debut).toEqual({ npn: 1 });
  });

  it('参照コスト: 面 21 = 20、22 = 45、23 = 60、24 = 90、25 = 180', () => {
    expect([21, 22, 23, 24, 25].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([20, 45, 60, 90, 180]);
  });
});

describe('面 21〜25 の仕様値', () => {
  it('面 21: LED の電流は約 10.1 mA', () => {
    const s = getTarget(getStage(21)).samples[0];
    expect(s[s.length - 1] * 1000).toBeCloseTo(10.1, 1);
  });

  it('面 22: 目標の平均は約 5.1 V、想定解のリップルは 0.02 V 以下', () => {
    const stage = getStage(22);
    expect(getTarget(stage).average ?? NaN).toBeCloseTo(5.12, 1);
    expect(evaluateBoard(stage, solution(stage)).judge?.ripple ?? Infinity).toBeLessThan(0.02);
  });

  it('面 23: OUT は約 0.2 V と 9 V の間を行き来する', () => {
    const s = Array.from(getTarget(getStage(23)).samples[0]);
    expect(Math.min(...s)).toBeCloseTo(0.2, 1);
    expect(Math.max(...s)).toBeCloseTo(9, 1);
  });

  it('面 24: 0.5〜1 s の OUT はおよそ −0.6〜+0.7 V', () => {
    const s = Array.from(getTarget(getStage(24)).samples[0]).slice(100);
    expect(Math.min(...s)).toBeCloseTo(-0.62, 1);
    expect(Math.max(...s)).toBeCloseTo(0.7, 1);
  });

  it('面 25: 約 1.5 Hz・振れ幅 約 8.8 V で発振する', () => {
    const osc = getTarget(getStage(25)).oscillation?.[0];
    expect(osc?.hz ?? NaN).toBeGreaterThan(1.4);
    expect(osc?.hz ?? NaN).toBeLessThan(1.6);
    expect(osc?.pp ?? NaN).toBeGreaterThan(8.5);
  });
});

describe('面 21〜25 の通らないこと', () => {
  it('面 21: 1 kΩ(約 7 mA)と 470 Ω(約 14.6 mA)は passed でない', () => {
    const stage = withoutKit(getStage(21)); // 部品セットにない値を確かめるので、部品セットを外す
    expect(notPassed(stage, withValue(solution(stage), 'p1', 1000))).toBeGreaterThan(0.1);
    expect(notPassed(stage, withValue(solution(stage), 'p1', 470))).toBeGreaterThan(0.1);
  });

  it('面 22: ツェナーの向きが逆(約 0.9 V)は passed でない', () => {
    const stage = getStage(22);
    const reversed = mapPart(solution(stage), 'p2', (p) => ({ ...p, y: 8, rot: 90 }));
    expect(notPassed(stage, reversed)).toBeGreaterThan(0.5);
  });

  it('面 22: 抵抗 2 本の分圧は、上限がなくても平均が近い値でリップルで不合格', () => {
    // 上限(抵抗 1 本)では組めないので、上限を外した面で判定だけを確かめる
    const free: StageDef = withoutKit(getStage(22));
    for (const r of [470, 560, 620, 680]) {
      const divider = mapPart(solution(free), 'p2', () => ({ id: 'p2', type: 'resistor', x: 11, y: 10, rot: 270, value: r }));
      const ev = evaluateBoard(free, divider);
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed, `470 Ω / ${r} Ω`).toBe(false);
      expect(ev.judge?.ripple ?? 0).toBeGreaterThan(0.9);
    }
  });

  it('面 23: 抵抗だけ(トランジスタなし)は passed でない', () => {
    const stage = getStage(23);
    const noNpn = removePart(solution(stage), 'p2');
    expect(notPassed(stage, noNpn)).toBeGreaterThan(0.3);
    // ベースの抵抗を OUT へつないだ分圧も通らない
    expect(notPassed(stage, addWires(noNpn, wire('w9', [8, 7], [10, 7]), wire('w10', [10, 7], [10, 6])))).toBeGreaterThan(0.3);
  });

  it('面 24: コンデンサなし(コレクタを OUT に直結)とエミッタの抵抗なしは passed でない', () => {
    const stage = getStage(24);
    const noCap = addWires(removePart(solution(stage), 'p4'), wire('w20', [9, 6], [11, 6]));
    expect(notPassed(stage, noCap)).toBeGreaterThan(1);
    const noRe = addWires(removePart(solution(stage), 'p2'), wire('w20', [9, 9], [9, 11]));
    expect(notPassed(stage, noRe)).toBeGreaterThan(0.2);
  });

  it('面 25: トランジスタ 1 個は発振せず、ベース抵抗 22 kΩ ×2 は周波数が約 2 倍で passed でない', () => {
    const stage = withoutKit(getStage(25));
    const one = removePart(removeWire(solution(stage), 'w14'), 'p1');
    expect(notPassed(stage, one)).toBe(1);
    const fast = withValue(withValue(solution(stage), 'p5', 22000), 'p6', 22000);
    expect(notPassed(stage, fast)).toBeGreaterThan(0.5);
    const hz = evaluateBoard(stage, fast).judge?.oscillation?.[0].hz ?? NaN;
    expect(hz / (getTarget(stage).oscillation?.[0].hz ?? NaN)).toBeGreaterThan(1.8);
  });
});
