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
    it(`面 ${id}: 想定解は合格・焼けなし・熱くない・警告なし、OUT は ±0.630 V`, () => {
      const stage = getStage(id);
      expect(stage.sound).toBe(true);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      const v = waveOut(stage, solution(stage));
      near(Math.max(...v), 0.63);
      near(Math.min(...v), -0.63);
    });
  }

  it('面 84: 固定部品は面 83 の想定解と同じ座標(マイクだけ ±0.1 V)', () => {
    const s82 = getStage(83);
    const s83 = getStage(84);
    const at = (s: StageDef) => s.fixedParts.map((p) => `${p.type}@${p.x},${p.y},${p.rot}`);
    expect(at(s83)).toEqual(expect.arrayContaining(['npn@5,7,0', 'pnp@5,9,0', 'speaker@12,8,90', 'acSource@2,10,90']));
    for (const part of s82.reference.parts) expect(at(s83)).toContain(`${part.type}@${part.x},${part.y},${part.rot}`);
    expect(s83.kit).toEqual({ pot: { count: 1, values: [10000] }, resistor: { count: 2, values: [1000, 10000] } });
    expect((s83.fixedWires ?? []).some((x) => x.from.x === 2 && x.from.y === 9 && x.to.y === 10)).toBe(false);
  });

  it('面 84: つまみ 0.27〜0.33 で合格、0.25・0.35 と 0.5(置いたまま)は不合格', () => {
    const stage = getStage(84);
    const sol = solution(stage);
    for (const s of [0.27, 0.3, 0.33]) expect(evaluateBoard(stage, withSetting(sol, s)).judge?.passed, `つまみ ${s}`).toBe(true);
    for (const s of [0.25, 0.35, 0.5]) fails(stage, withSetting(sol, s));
  });

  it('面 84: つまみなしでマイクを + 入力へ直結すると ±2.1 V で不合格', () => {
    const stage = getStage(84);
    const board: BoardState = { ...solution(stage), parts: solution(stage).parts.filter((p) => p.type !== 'pot'), wires: [...solution(stage).wires.filter((x) => x.id.startsWith('fw')), w('x1', [2, 9], [2, 10])] };
    const v = waveOut(stage, board);
    near(Math.max(...v), 2.099);
    fails(stage, board);
  });
});
