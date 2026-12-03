// オーディオアンプの面 84・85(T197): 想定解の数値と、通らない盤面。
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

describe('オーディオアンプの面 84・85', () => {
  for (const id of [84, 85]) {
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

  it('面 84: 固定部品は面 83 の想定解と同じ座標(マイクだけ ±0.1 V)', () => {
    const s82 = getStage(83);
    const s83 = getStage(84);
    const at = (s: StageDef) => s.fixedParts.map((p) => `${p.type}@${p.x},${p.y},${p.rot}`);
    expect(at(s83)).toEqual(expect.arrayContaining(['npn@5,7,0', 'pnp@5,9,0', 'speaker@12,8,90', 'acSource@2,10,90']));
    for (const part of s82.reference.parts) expect(at(s83)).toContain(`${part.type}@${part.x},${part.y},${part.rot}`);
    expect(s83.limits).toEqual({ pot: 1 });
    expect((s83.fixedWires ?? []).some((x) => x.from.x === 2 && x.from.y === 9 && x.to.y === 10)).toBe(false);
  });

  it('面 84: つまみ 0.45〜0.55 で合格、0.4・0.6 は不合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    for (const s of [0.45, 0.475, 0.525, 0.55]) expect(evaluateBoard(stage, withSetting(sol, s)).judge?.passed, `つまみ ${s}`).toBe(true);
    for (const s of [0.4, 0.6]) fails(stage, withSetting(sol, s));
  });

  it('面 84: つまみなしでマイクを + 入力へ直結すると ±2.1 V で不合格', () => {
    const stage = getStage(84);
    const board: BoardState = { ...solution(stage), parts: solution(stage).parts.filter((p) => p.type !== 'pot'), wires: [...solution(stage).wires.filter((x) => x.id.startsWith('fw')), w('x1', [2, 9], [2, 10])] };
    const v = waveOut(stage, board);
    near(Math.max(...v), 2.099);
    fails(stage, board);
  });

  it('面 85: 帰りをオペアンプの出力からにすると不合格', () => {
    const stage = getStage(85);
    const sol = solution(stage);
    const keep = (x: Wire): boolean => !(x.from.y === 5 || x.to.y === 5);
    const board: BoardState = { ...sol, wires: [...sol.wires.filter(keep), w('x1', [4, 6], [5, 6]), w('x2', [5, 6], [5, 7])] };
    near(Math.max(...waveOut(stage, board)), 0.346, 0.02);
    fails(stage, board);
  });

  it('面 85: 20 kΩ を 10 kΩ にすると不合格', () => {
    const stage = getStage(85);
    const sol = solution(stage);
    const board: BoardState = { ...sol, parts: sol.parts.map((p) => (p.type === 'resistor' && p.value === 20000 ? { ...p, value: 10000 } : p)) };
    near(Math.max(...waveOut(stage, board)), 0.55, 0.02);
    fails(stage, board);
  });

  it('面 85: トランジスタなしでスピーカーを直結すると、オペアンプが焼ける', () => {
    const stage = getStage(85);
    const sol = solution(stage);
    const board: BoardState = {
      ...sol,
      parts: sol.parts.filter((p) => p.type !== 'npn' && p.type !== 'pnp'),
      wires: [...sol.wires.filter((x) => ['w1', 'w2', 'w3'].includes(x.id)), w('x1', [4, 6], [5, 6]), w('x2', [5, 6], [5, 8]), w('x3', [5, 8], [12, 8])],
    };
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.burned.map((b) => b.partId)).toEqual(['p1']);
  });
});
