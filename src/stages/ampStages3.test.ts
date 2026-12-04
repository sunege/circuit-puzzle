// オーディオアンプの面 84(T197): 想定解の数値と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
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
const fails = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};
const withSetting = (board: BoardState, setting: number): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.type === 'pot' ? { ...p, setting } : p)),
});

describe('オーディオアンプの面 84', () => {
  for (const id of [84]) {
    it(`面 ${id}: 想定解は合格・焼けなし・熱くない・警告なし、OUT は ±1.050 V`, () => {
      const stage = getStage(id);
      expect(stage.sound).toBe(true);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      const v = waveOut(stage, solution(stage));
      near(Math.max(...v), 1.05);
      near(Math.min(...v), -1.05);
    });
  }

  it('面 84: 固定部品は面 83 と同じ(マイクだけ ±0.1 V)・トランジスタは固定にない', () => {
    const s83 = getStage(83);
    const s84 = getStage(84);
    const at = (s: StageDef) => s.fixedParts.map((p) => `${p.type}@${p.x},${p.y},${p.rot}`);
    expect(at(s84).filter((x) => !x.startsWith('acSource'))).toEqual(at(s83).filter((x) => !x.startsWith('acSource')));
    expect(at(s84).some((x) => x.startsWith('npn') || x.startsWith('pnp'))).toBe(false);
    expect(s84.fixedParts.find((p) => p.id === 'v1')?.params?.amplitude).toBe(0.1);
    expect(s84.limits).toEqual({ npn: 1, pnp: 1, pot: 1 });
    expect((s84.fixedWires ?? []).length).toBe(3);
    expect((s84.fixedWires ?? []).some((x) => x.from.x === 2 && x.from.y === 9 && x.to.y === 10)).toBe(false);
  });

  it('面 84: つまみ 0.45〜0.55 で合格、0.4・0.6 は不合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    for (const s of [0.45, 0.475, 0.525, 0.55]) expect(evaluateBoard(stage, withSetting(sol, s)).judge?.passed, `つまみ ${s}`).toBe(true);
    for (const s of [0.4, 0.6]) fails(stage, withSetting(sol, s));
  });

  it('面 84: つまみなしでマイクを + 入力へ直結すると ±2.1 V で不合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    const board: BoardState = { ...sol, parts: sol.parts.filter((p) => p.type !== 'pot'), wires: [...sol.wires.filter((x) => !['w1', 'w2'].includes(x.id)), w('x1', [2, 9], [2, 10])] };
    const v = waveOut(stage, board);
    near(Math.max(...v), 2.099);
    fails(stage, board);
  });

  it('面 84: 帰りをオペアンプの出力からとると ±0.345 V で不合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    const board: BoardState = { ...sol, wires: [...sol.wires.filter((x) => !['w8', 'w9'].includes(x.id)), w('x1', [4, 5], [5, 5]), w('x2', [5, 5], [5, 7])] };
    const v = waveOut(stage, board);
    near(Math.max(...v), 0.345);
    fails(stage, board);
  });

  it('面 84: 可変抵抗を別の場所 (3,11) に置いても合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    const pot = sol.parts.find((p) => p.type === 'pot');
    if (!pot) throw new Error('no pot');
    const board: BoardState = {
      ...sol,
      parts: sol.parts.map((p) => (p.type === 'pot' ? { ...p, x: 3, y: 11, rot: 0 } : p)),
      wires: [...sol.wires.filter((x) => !['w1', 'w2'].includes(x.id)), w('y1', [2, 10], [3, 10]), w('y2', [3, 10], [3, 11]), w('y3', [5, 11], [5, 12]), w('y4', [4, 10], [4, 9]), w('y5', [4, 9], [3, 9]), w('y6', [3, 9], [2, 9])],
    };
    expect(evaluateBoard(stage, board).judge?.passed).toBe(true);
  });

  it('面 84: 何も置かないと不合格', () => {
    const stage = getStage(84);
    fails(stage, withFixedParts(stage.fixedParts, { parts: [], wires: [] }, stage.fixedWires));
  });
});
