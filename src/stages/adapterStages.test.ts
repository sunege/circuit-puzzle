// AC アダプタの面 75〜77(T191): 想定解の数値と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { displayNo, worldOf } from './worlds';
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
const fromStep = (v: number[], s: number): number[] => v.slice(s);
const meanOf = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const rippleOf = (v: number[]): number => Math.max(...v) - Math.min(...v);
const fails = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};
const withCap = (b: BoardState, value: number): BoardState => ({ ...b, parts: b.parts.map((p) => (p.type === 'capacitor' && p.id === 'p1' ? { ...p, value } : p)) });

describe('AC アダプタの面 75〜77 の想定解', () => {
  for (const id of [75, 76, 77]) {
    it(`面 ${id}: 想定解は合格・焼けなし・警告なし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
    });
  }

  it('面 75: 最大 12.763 V・最小 0 V、42 で 12.079 V、83 で 0 V、125 で 12.758 V', () => {
    const stage = getStage(75);
    const v = waveOut(stage, solution(stage));
    near(Math.max(...v), 12.763);
    near(Math.min(...v), 0);
    near(v[42], 12.079);
    near(v[83], 0);
    near(v[125], 12.758);
  });

  it('面 76: 0.4 s 以降の平均 11.362 V・リップル 0.086 V', () => {
    const stage = getStage(76);
    const v = fromStep(waveOut(stage, solution(stage)), 4000);
    near(meanOf(v), 11.362);
    near(rippleOf(v), 0.086, 0.05);
  });

  it('面 77: 0.1 s 以降の平均 5.114 V・リップル 0.005 V', () => {
    const stage = getStage(77);
    const v = fromStep(waveOut(stage, solution(stage)), 1000);
    near(meanOf(v), 5.114);
    near(rippleOf(v), 0.005);
  });

  it('設定: 固定部品・上限・ワールド 9・表示番号・注意文', () => {
    expect(worldOf(75)?.title).toBe('電源アダプタ');
    expect([75, 76, 77].map((id) => displayNo(id))).toEqual([72, 73, 74]);
    expect([75, 76, 77].map((id) => getStage(id).kit)).toEqual([
      { transformer: { count: 2, values: [10, 20] }, diode: { count: 5 } },
      { capacitor: { count: 3, values: [0.00001, 0.0001, 0.001] } },
      { resistor: { count: 2, values: [470, 4700] }, zener: { count: 2, values: [3.3, 5.1] } },
    ]);
    for (const id of [75, 76, 77]) expect(getStage(id).goal).toContain('実物のコンセントには、さわらない・つながない');
  });

  it('面 76・77 の固定部品は、面 75 の想定解(と 1000 µF)と同じ座標・同じ形', () => {
    const s75 = getStage(75);
    const ref = s75.reference.parts.map((p) => ({ type: p.type, x: p.x, y: p.y, rot: p.rot, value: p.value }));
    for (const id of [76, 77]) {
      const fixed = getStage(id).fixedParts.filter((p) => p.type === 'transformer' || p.type === 'diode');
      expect(fixed.map((p) => ({ type: p.type, x: p.x, y: p.y, rot: p.rot, value: p.value }))).toEqual(ref);
      expect(fixed.map((p) => p.id)).toEqual(['xf1', 'd1', 'd2', 'd3', 'd4']);
    }
    const c76 = getStage(76).reference.parts[0];
    const c1 = getStage(77).fixedParts.find((p) => p.id === 'c1');
    expect({ x: c1?.x, y: c1?.y, rot: c1?.rot, value: c1?.value }).toEqual({ x: c76.x, y: c76.y, rot: c76.rot, value: c76.value });
  });
});

describe('通ってはいけない盤面(面 75〜77)', () => {
  it('面 75: ダイオード 1 個の半波整流は不合格', () => {
    const stage = getStage(75);
    const sol = solution(stage);
    // ブリッジをやめ、s1 → ダイオード → OUT、s2 → GND
    const b: BoardState = {
      ...sol,
      parts: sol.parts.filter((p) => p.id === 'p1' || p.id === 'p2'),
      wires: [
        ...sol.wires.filter((x) => ['w1', 'w2', 'w3'].includes(x.id) || x.id.startsWith('fw')),
        w('x1', [7, 3], [8, 3]), w('x2', [10, 3], [16, 3]), w('x3', [7, 5], [7, 12]), w('x4', [7, 12], [7, 14]),
      ],
    };
    const half: BoardState = { ...b, parts: b.parts.map((p) => (p.id === 'p2' ? { ...p, x: 8, y: 3, rot: 0 as const } : p)) };
    fails(stage, half);
  });

  it('面 76: 680 µF は合格(リップル 0.104 V)、330 µF は不合格(0.212 V)', () => {
    const stage = withoutKit(getStage(76));
    const sol = solution(stage);
    const ok = evaluateBoard(stage, withCap(sol, 0.00068));
    expect(ok.judge?.passed).toBe(true);
    const bad = withCap(sol, 0.00033);
    near(rippleOf(fromStep(waveOut(stage, bad), 4000)), 0.212, 0.05);
    fails(stage, bad);
  });

  it('面 77: ツェナーなし(平均 7.575 V)・ツェナー逆向き(平均 0.894 V)は不合格', () => {
    const stage = getStage(77);
    const sol = solution(stage);
    const none: BoardState = { ...sol, parts: sol.parts.filter((p) => p.type !== 'zener'), wires: sol.wires.filter((x) => !['w2', 'w3'].includes(x.id)) };
    near(meanOf(fromStep(waveOut(stage, none), 1000)), 7.575);
    fails(stage, none);
    const rev: BoardState = { ...sol, parts: sol.parts.map((p) => (p.type === 'zener' ? { ...p, rot: 90 as const, y: 5 } : p)) };
    near(meanOf(fromStep(waveOut(stage, rev), 1000)), 0.894);
    fails(stage, rev);
  });
});
