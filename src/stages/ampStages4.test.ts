// オーディオアンプの面 82(T198): ダイオード付きのプッシュプルでスピーカーを鳴らす。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const withR = (board: BoardState, ohms: number): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.type === 'resistor' && p.id.startsWith('p') ? { ...p, value: ohms } : p)),
});
const outWave = (stage: StageDef, board: BoardState): number[] => {
  const ev = evaluateBoard(stage, board);
  const pr = ev.probes[0];
  if (pr.kind !== 'voltage' || !ev.sim) throw new Error('no probe');
  return Array.from(ev.sim.voltages[pr.node]);
};

describe('面 82: ダイオード付きでスピーカーを鳴らす', () => {
  const stage = getStage(82);
  const sol = solution(stage);

  it('想定解は合格・焼けなし・警告なしで、OUT は ±1.03 V', () => {
    expect(stage.sound).toBe(true);
    const ev = evaluateBoard(stage, sol);
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.warnings).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    const v = outWave(stage, sol);
    expect(Math.max(...v)).toBeCloseTo(1.032, 1);
    expect(Math.min(...v)).toBeCloseTo(-1.032, 1);
  });

  it('抵抗 1 kΩ・4.7 kΩ でも合格する', () => {
    for (const ohms of [1000, 4700]) {
      const ev = evaluateBoard(withoutKit(stage), withR(sol, ohms)); // 部品セットにない値はキットを外して確かめる
      expect(ev.burned, `${ohms} Ω`).toEqual([]);
      expect(ev.judge?.passed, `${ohms} Ω`).toBe(true);
    }
  });

  it('抵抗 10 kΩ(面 56 の値)は山がつぶれて不合格', () => {
    const board = withR(sol, 10000);
    expect(Math.max(...outWave(stage, board))).toBeCloseTo(0.619, 1);
    const ev = evaluateBoard(stage, board);
    expect(ev.judge?.passed).toBe(false);
  });

  it('抵抗 470 Ω はトランジスタが焼けて不合格', () => {
    const ev = evaluateBoard(withoutKit(stage), withR(sol, 470));
    expect(ev.burned.map((b) => b.partId).sort()).toEqual(['p1', 'p2']);
  });

  it('トランジスタなしでオペアンプの出力をスピーカーへつなぐと、オペアンプが焼ける', () => {
    const board: BoardState = { ...sol, parts: [], wires: [w('x1', [5, 8], [12, 8])] };
    const ev = evaluateBoard(stage, board);
    expect(ev.burned.map((b) => b.partId)).toEqual(['op1']);
  });

  it('何も置かないと不合格', () => {
    const board: BoardState = { ...sol, parts: [], wires: [] };
    const ev = evaluateBoard(stage, board);
    expect(ev.judge?.passed).toBe(false);
  });
});
