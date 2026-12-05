// 故障を探す面 40〜43(T105): 直した回路の合格・故障のままの測定値・別の部品の交換では合格しないこと。
import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { evaluateBoard } from './evaluate';
import { repairPart } from './fault';
import { getStage } from './index';
import { getTarget } from './target';
import { withStageFixtures } from './types';
import type { StageDef } from './types';

const start = (stage: StageDef): BoardState => withStageFixtures(stage, { parts: [], wires: [] });

/** 盤の格子点 "x,y" の、終わりの時刻の電圧。 */
function lastV(stage: StageDef, board: BoardState, point: string): number {
  const ev = evaluateBoard(stage, board);
  const node = ev.pointNodes?.[point];
  if (node === undefined || !ev.sim) throw new Error(`点 ${point} が読めません`);
  const v = ev.sim.voltages[node];
  return v[v.length - 1];
}

/** 区間 [fromS, 終わり] の電圧の最小・最大。 */
function range(stage: StageDef, board: BoardState, point: string, fromS: number): [number, number] {
  const ev = evaluateBoard(stage, board);
  const node = ev.pointNodes?.[point];
  if (node === undefined || !ev.sim) throw new Error(`点 ${point} が読めません`);
  const dt = stage.dtS ?? 1e-3;
  const v = ev.sim.voltages[node].filter((_, i) => i * dt >= fromS);
  return [Math.min(...v), Math.max(...v)];
}

const repairedBoard = (stage: StageDef, ...ids: string[]): BoardState => ids.reduce((b, id) => repairPart(stage, b, id), start(stage));

describe('故障の面 40〜43 の共通', () => {
  for (const [id, fix, others] of [
    [40, 'r2', ['r1', 'r3']],
    [41, 'r2', ['r1', 'r3']],
    [42, 'c1', ['r1']],
    [43, 'c2', ['c1', 'r1', 'd1', 'r2']],
  ] as const) {
    it(`面 ${id}: ${fix} だけ交換すると星 3 つで合格。何もしない・ほかの部品だけの交換では合格しない`, () => {
      const stage = getStage(id);
      expect(stage.limits).toEqual({});
      expect(stage.fault?.partId).toBe(fix);
      expect(stage.reference.repaired).toEqual([fix]);
      expect(evaluateBoard(stage, start(stage)).judge?.passed).toBe(false);
      const ev = evaluateBoard(stage, repairedBoard(stage, fix));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      for (const other of others) expect(evaluateBoard(stage, repairedBoard(stage, other)).judge?.passed, `${other} だけ`).toBe(false);
    });
  }
});

describe('面 40「電圧が出ない」(R2 が断線)', () => {
  const stage = getStage(40);
  it('故障のまま: 1 つ目と 2 つ目の間 9 V・OUT 0 V、R2 の両側が 9 V と 0 V。直すと 6.82 V・4.639 V', () => {
    const b = start(stage);
    expect(lastV(stage, b, '7,2')).toBeCloseTo(9, 2);
    expect(lastV(stage, b, '9,2')).toBeCloseTo(0, 2);
    expect(lastV(stage, b, '11,2')).toBeCloseTo(0, 2);
    const ok = repairedBoard(stage, 'r2');
    expect(lastV(stage, ok, '7,2')).toBeCloseTo(6.82, 2);
    expect(lastV(stage, ok, '11,2')).toBeCloseTo(4.639, 2);
    expect(getTarget(stage).referenceCost).toBe(5);
  });
});

describe('面 41「電圧が高すぎる」(R2 がショート)', () => {
  const stage = getStage(41);
  it('故障のまま: 1 つ目と 2 つ目の間も OUT も 4.5 V。直すと 6 V・3 V', () => {
    const b = start(stage);
    expect(lastV(stage, b, '7,2')).toBeCloseTo(4.5, 2);
    expect(lastV(stage, b, '11,2')).toBeCloseTo(4.5, 2);
    const ok = repairedBoard(stage, 'r2');
    expect(lastV(stage, ok, '7,2')).toBeCloseTo(6, 2);
    expect(lastV(stage, ok, '11,2')).toBeCloseTo(3, 2);
  });
});

describe('面 42「ゆっくり上がらない」(C が 10 µF)', () => {
  const stage = getStage(42);
  const at = (board: BoardState, t: number): number => {
    const ev = evaluateBoard(stage, board);
    const node = ev.pointNodes?.['11,2'];
    if (node === undefined || !ev.sim) throw new Error('OUT が読めません');
    return ev.sim.voltages[node][Math.round(t / (stage.dtS ?? 1e-3))];
  };
  it('t = 1.5 s で故障のまま 9 V、直すと 5.691 V', () => {
    expect(at(start(stage), 1.5)).toBeCloseTo(9, 1);
    expect(at(repairedBoard(stage, 'c1'), 1.5)).toBeCloseTo(5.691, 2);
  });

  it('閉じた直後の抵抗の電流は、故障のままでも正常でもほぼ同じ(0.88〜0.90 mA)', () => {
    for (const board of [start(stage), repairedBoard(stage, 'c1')]) {
      const ev = evaluateBoard(stage, board);
      const cur = ev.sim?.currents['r1'];
      if (!cur) throw new Error('r1 の電流がありません');
      const i = cur[Math.round(0.501 / (stage.dtS ?? 1e-3))];
      expect(Math.abs(i) * 1000).toBeGreaterThan(0.87);
      expect(Math.abs(i) * 1000).toBeLessThan(0.91);
    }
  });
});

describe('面 43「ボス: 平らにならない」(C2 が断線)', () => {
  const stage = getStage(43);
  it('故障のまま OUT が 4.155〜4.496 V と揺れ、n1 はほぼ正常。直すと OUT 4.258〜4.325 V', () => {
    const [lo, hi] = range(stage, start(stage), '11,2', 1);
    expect([lo, hi]).toEqual([expect.closeTo(4.155, 1), expect.closeTo(4.496, 1)]);
    const ok = repairedBoard(stage, 'c2');
    const [olo, ohi] = range(stage, ok, '10,2', 1);
    expect([olo, ohi]).toEqual([expect.closeTo(4.258, 2), expect.closeTo(4.325, 2)]);
    const [nlo, nhi] = range(stage, ok, '6,2', 1);
    expect([nlo, nhi]).toEqual([expect.closeTo(4.556, 2), expect.closeTo(4.94, 2)]);
  });
});
