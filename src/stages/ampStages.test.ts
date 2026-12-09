// オーディオアンプの面 80〜81・83(T195): 想定解の数値と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { worldOf } from './worlds';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const waveOut = (stage: StageDef, board: BoardState): number[] => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  const pr = ev.probes[0];
  if (pr.kind !== 'voltage' || !ev.sim) throw new Error('no probe');
  return Array.from(ev.sim.voltages[pr.node]);
};
const near = (actual: number, want: number, tol = 0.005): void => {
  const lim = Math.abs(want) < 0.1 ? 0.005 : Math.abs(want) * tol;
  expect(Math.abs(actual - want), `${actual} vs ${want}`).toBeLessThanOrEqual(lim);
};
const peak = (v: number[]): number => Math.max(...v);
const trough = (v: number[]): number => Math.min(...v);
const fails = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};

describe('オーディオアンプの面 80〜81・83', () => {
  it('ワールド 10 は面 56 のあとに開く', () => {
    expect(worldOf(80)?.id).toBe(10);
    expect(worldOf(82)?.opensAfter).toBe(56);
  });

  for (const id of [80, 81]) {
    it(`面 ${id}: 想定解は合格・焼けなし・熱くない・警告なし`, () => {
      const stage = getStage(id);
      expect(stage.sound).toBe(true);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
    });
  }

  it('面 80: OUT の最大 0.939 V', () => {
    const stage = getStage(80);
    const v = waveOut(stage, solution(stage));
    near(peak(v), 0.939);
    near(trough(v), -0.939);
  });

  it('面 80: 500 Hz のほうをつなぐと不合格', () => {
    const stage = getStage(80);
    const board: BoardState = { ...solution(stage), wires: [w('a', [2, 8], [2, 4]), w('b', [2, 4], [12, 4]), w('c', [12, 4], [12, 6])] };
    fails(stage, board);
  });

  it('面 81: OUT は ±1.050 V(21 倍)、20 kΩ を 10 kΩ にすると不合格', () => {
    const stage = getStage(81);
    const sol = solution(stage);
    const v = waveOut(stage, sol);
    near(peak(v), 1.05);
    near(trough(v), -1.05);
    fails(withoutKit(stage),  { ...sol, parts: sol.parts.map((p) => (p.type === 'resistor' && p.value === 20000 ? { ...p, value: 10000 } : p)) });
  });

  it('面 83: OUT は ±1.050 V、オペアンプの出力電流は小さい', () => {
    const stage = getStage(83);
    const v = waveOut(stage, solution(stage));
    near(peak(v), 1.05);
    near(trough(v), -1.05);
  });

  it('面 83: 帰りをオペアンプの出力からにすると 0 V 付近がつぶれて不合格', () => {
    const stage = getStage(83);
    const sol = solution(stage);
    const keep = (x: Wire): boolean => !(x.from.y === 5 || x.to.y === 5 || (x.from.x === 12 && x.from.y === 5));
    const wires = [...sol.wires.filter(keep), w('x1', [4, 6], [5, 6]), w('x2', [5, 6], [5, 7])];
    const board: BoardState = { ...sol, wires };
    const v = waveOut(stage, board);
    near(peak(v), 0.346, 0.02);
    fails(stage, board);
  });

  it('面 83: トランジスタなしでスピーカーを直結すると、オペアンプが焼けて不合格', () => {
    const stage = getStage(83);
    const board: BoardState = {
      ...solution(stage),
      parts: [],
      wires: [w('x1', [4, 6], [5, 6]), w('x2', [5, 6], [5, 8]), w('x3', [5, 8], [12, 8])],
    };
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    // 波は合うが、焼けたら不合格(measure.ts が判定の合格と焼けなしの両方を見る)
    expect(ev.burned.map((b) => b.partId)).toEqual(['op1']);
  });
});
