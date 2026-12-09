// オーディオアンプの面 85(T199): バランス入力のボス。想定解の数値と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { getReferenceWave } from './target';

const stage = getStage(85);
const sol: BoardState = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const drop = (b: BoardState, ws: [number, number][][], add: Wire[] = [], parts: string[] = []): BoardState => ({
  ...b,
  parts: b.parts.filter((p) => !parts.includes(p.id)),
  wires: [...b.wires.filter((x) => !ws.some(([a, c]) => x.from.x === a[0] && x.from.y === a[1] && x.to.x === c[0] && x.to.y === c[1])), ...add],
});
const setVal = (b: BoardState, ids: string[], value: number): BoardState => ({
  ...b,
  parts: b.parts.map((p: PlacedPart) => (ids.includes(p.id) ? { ...p, value } : p)),
});
const outWave = (board: BoardState): number[] => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  const pr = ev.probes[0];
  if (pr.kind !== 'voltage' || !ev.sim) throw new Error('no probe');
  return Array.from(ev.sim.voltages[pr.node]);
};

describe('面 85: ボス 雑音の乗ったマイク', () => {
  it('制限なし・sound・観測 0.02 s、入力 1 が線 A(v1)', () => {
    expect(stage.limits).toBeUndefined();
    expect(stage.sound).toBe(true);
    expect(stage.durationS).toBe(0.02);
    expect(stage.fixedParts.filter((p) => p.type === 'acSource').map((p) => p.id)).toEqual(['v1', 'v2']);
  });

  it('想定解は合格・焼けなし・警告なしで、OUT は ±1.000 V', () => {
    const ev = evaluateBoard(stage, sol);
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.warnings).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    const v = outWave(sol);
    expect(Math.max(...v)).toBeCloseTo(1, 2);
    expect(Math.min(...v)).toBeCloseTo(-1, 2);
  });

  it('10 kΩ・200 kΩ の組でも合格する', () => {
    const b = setVal(setVal(sol, ['p3', 'p5'], 200000), ['p2', 'p4'], 10000);
    const ev = evaluateBoard(withoutKit(stage), b); // 部品セットにない値はキットを外して確かめる
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.error).toBeCloseTo(0, 2);
  });

  it('+ 側の 20 kΩ を 22 kΩ にしても合格(精度の星はなし)', () => {
    const ev = evaluateBoard(withoutKit(stage), setVal(sol, ['p3'], 22000));
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.error).toBeCloseTo(0.015, 2);
    expect(ev.judge?.stars.precision).toBe(false);
  });

  it('+ 側の 20 kΩ なしは不合格(誤差 0.178)', () => {
    const b = drop(sol, [[[2, 8], [2, 12]]], [], ['p3']);
    const ev = evaluateBoard(stage, b);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.error).toBeCloseTo(0.178, 2);
  });

  it('線 B を使わないと、ハムも 21 倍になりスピーカーが焼ける', () => {
    const b = drop(sol, [[[0, 5], [0, 10]], [[2, 5], [0, 5]]], [w('y', [2, 5], [2, 6]), w('y2', [2, 6], [1, 6]), w('y3', [1, 6], [1, 12])]);
    const ev = evaluateBoard(stage, b);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.burned.map((x) => x.partId)).toContain('sp1');
  });

  it('帰りをオペアンプの出力からにすると不合格(誤差 0.289)', () => {
    const b = drop(sol, [[[6, 4], [12, 4]], [[12, 4], [12, 7]]], [w('y1', [6, 4], [7, 4]), w('y2', [7, 4], [7, 6])]);
    const ev = evaluateBoard(stage, b);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.error).toBeCloseTo(0.289, 2);
  });

  it('トランジスタなしでスピーカーを直結すると、オペアンプが焼ける', () => {
    const b = drop(sol, [[[7, 6], [7, 8]]], [w('y1', [7, 7], [8, 7]), w('y2', [8, 7], [8, 10]), w('y3', [8, 10], [11, 10]), w('y4', [11, 10], [11, 7])], ['p6', 'p7']);
    const ev = evaluateBoard(stage, b);
    expect(ev.burned.map((x) => x.partId)).toContain('p1');
    expect(ev.judge?.passed).toBe(false);
  });

  it('何も置かないと不合格(誤差 0.354)', () => {
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, { parts: [], wires: [] }, stage.fixedWires));
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.error).toBeCloseTo(0.354, 2);
  });

  it('目標の音はハムなしの声で、最初と最後がなめらかにつながる', () => {
    const ref = getReferenceWave(stage);
    const v = Array.from(ref?.values ?? []);
    expect(v.length).toBeGreaterThan(0);
    expect(Math.max(...v)).toBeCloseTo(1, 1);
    expect(Math.abs(v[0] - v[v.length - 1])).toBeLessThan(0.35);
  });
});
