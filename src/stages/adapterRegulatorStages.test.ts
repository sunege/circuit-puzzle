// AC アダプタの面 78・79(T192): 想定解の数値と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart as Part, Wire } from '../board/model';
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
  expect(Math.abs(actual - want), `${actual} vs ${want}`).toBeLessThanOrEqual(Math.abs(want) * tol);
};
const slice = (v: number[], from: number, to = v.length): number[] => v.slice(from, to);
const meanOf = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const rippleOf = (v: number[]): number => Math.max(...v) - Math.min(...v);
const passes = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(true);
};
const fails = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};
const mapParts = (b: BoardState, id: string, f: (p: Part) => Part): BoardState => ({ ...b, parts: b.parts.map((p) => (p.id === id ? f(p) : p)) });
const dropParts = (b: BoardState, ids: string[], wireIds: string[] = []): BoardState => ({
  ...b,
  parts: b.parts.filter((p) => !ids.includes(p.id)),
  wires: b.wires.filter((x) => !wireIds.includes(x.id)),
});
/** 0.05 s 以降(ステップ 500〜)の平均とリップル。 */
const stats = (v: number[]): { mean: number; ripple: number } => ({ mean: meanOf(slice(v, 500)), ripple: rippleOf(slice(v, 500)) });
/** ベースの抵抗(面 78 では p1、面 79 では p7)の値を変える。 */
const withBaseR = (b: BoardState, id: string, ohms: number): BoardState => mapParts(b, id, (p) => ({ ...p, value: ohms }));
/** ツェナーだけの定電圧(面 77 と同じ形)。想定解から抵抗・ダイオード・ツェナー・トランジスタと、その配線を外して、抵抗 ohms で C+ → OUT、ツェナー 5.1 V を足す。 */
const zenerOnly = (stage: StageDef, ohms: number): BoardState => {
  const sol = solution(stage);
  const front = stage.id === 79 ? ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] : [];
  const frontWires = stage.id === 79 ? Array.from({ length: 13 }, (_, i) => `w${i + 1}`) : [];
  return {
    ...sol,
    parts: [
      ...sol.parts.filter((p) => p.fixed || front.includes(p.id)),
      { id: 'q1', type: 'resistor', x: 10, y: 3, rot: 0, value: ohms },
      { id: 'q2', type: 'zener', x: 12, y: 7, rot: 270, value: 5.1 },
    ],
    wires: [
      ...sol.wires.filter((x) => x.fixed || frontWires.includes(x.id)),
      w('x1', [12, 3], [16, 3]), w('x2', [12, 5], [12, 3]), w('x3', [12, 7], [12, 14]),
    ],
  };
};

describe('AC アダプタの面 78・79 の想定解', () => {
  for (const id of [78, 79]) {
    it(`面 ${id}: 想定解は合格・焼けなし・警告なし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
    });
  }

  it('面 78: 0.05 s 以降の平均 4.405 V・リップル 0.009 V(切り替え前 4.409 V・後 4.403 V)', () => {
    const stage = getStage(78);
    const v = waveOut(stage, solution(stage));
    const s = stats(v);
    near(s.mean, 4.405);
    near(s.ripple, 0.009, 0.1);
    near(meanOf(slice(v, 1000, 1400)), 4.409);
    near(meanOf(slice(v, 2000, 3000)), 4.403);
  });

  it('面 78: ベースの抵抗 470 Ω は平均 4.415 V、2.2 kΩ は 4.401 V で、どちらも合格', () => {
    const stage = withoutKit(getStage(78));
    const sol = solution(stage);
    for (const [ohms, mean] of [[470, 4.415], [2200, 4.401]] as const) {
      const b = withBaseR(sol, 'p1', ohms);
      near(stats(waveOut(stage, b)).mean, mean);
      passes(stage, b);
    }
  });

  it('面 79: 0.05 s 以降の平均 5.136 V・リップル 0.037 V(切り替え前 5.147 V・後 5.130 V)', () => {
    const stage = getStage(79);
    const v = waveOut(stage, solution(stage));
    const s = stats(v);
    near(s.mean, 5.136);
    near(s.ripple, 0.037, 0.1);
    near(meanOf(slice(v, 1000, 1400)), 5.147);
    near(meanOf(slice(v, 2000, 3000)), 5.13);
  });

  it('面 79: ベースの抵抗 470 Ω は平均 5.181 V・リップル 0.066 V、2.2 kΩ は 5.113 V・0.023 V で、どちらも合格', () => {
    const stage = withoutKit(getStage(79));
    const sol = solution(stage);
    for (const [ohms, mean, rip] of [[470, 5.181, 0.066], [2200, 5.113, 0.023]] as const) {
      const b = withBaseR(sol, 'p7', ohms);
      const s = stats(waveOut(stage, b));
      near(s.mean, mean);
      near(s.ripple, rip, 0.1);
      passes(stage, b);
    }
  });

  it('設定: ワールド 9・表示番号・上限・支給・スイッチの時刻・注意文', () => {
    expect(worldOf(78)?.title).toBe('電源アダプタ');
    expect([78, 79].map((id) => displayNo(id))).toEqual([75, 76]);
    expect(getStage(78).kit).toEqual({
      resistor: { count: 2, values: [1000, 10000] }, zener: { count: 1, values: [5.1] }, transistor: { count: 2, types: ['npn', 'pnp'] },
    });
    expect(getStage(79).kit).toEqual({
      transformer: { count: 2, values: [10, 20] }, diode: { count: 5 }, capacitor: { count: 2, values: [0.00001, 0.001] },
      resistor: { count: 2, values: [1000, 10000] }, zener: { count: 1, values: [5.1] }, transistor: { count: 1, types: ['npn'] },
    });
    expect(getStage(79).debut).toEqual({ diode: 1 });
    expect(getStage(78).judge).toEqual({ type: 'ripple', fromS: 0.05, tolerance: 0.05, rippleMaxV: 0.05 });
    expect(getStage(79).judge).toEqual({ type: 'ripple', fromS: 0.05, tolerance: 0.05, rippleMaxV: 0.08 });
    for (const id of [78, 79]) {
      const s = getStage(id);
      expect(s.switchEvents).toEqual({ switch: [{ t: 0.15, closed: true }] });
      expect(s.durationS).toBe(0.3);
      expect(s.dtS).toBe(1e-4);
      expect(s.goal).toContain('実物のコンセントには、さわらない・つながない');
      const sw = s.fixedParts.find((p) => p.id === 'sw1');
      const r2 = s.fixedParts.find((p) => p.id === 'r2');
      expect([sw?.type, sw?.fixed, r2?.type, r2?.value, r2?.fixed]).toEqual(['switch', true, 'resistor', 100, true]);
    }
    expect(getStage(78).goal).toContain('100 Ω');
    expect(getStage(79).fixedParts.map((p) => p.id)).toEqual(['v1', 'r1', 'sw1', 'r2']);
  });

  it('面 78 の固定部品は面 77 と同じ座標・同じ形(トランス・ダイオード・1000 µF)', () => {
    const pick = (id: number) => getStage(id).fixedParts
      .filter((p) => ['xf1', 'd1', 'd2', 'd3', 'd4', 'c1'].includes(p.id))
      .map((p) => ({ id: p.id, type: p.type, x: p.x, y: p.y, rot: p.rot, value: p.value }));
    expect(pick(78)).toEqual(pick(77));
    expect(pick(78)).toHaveLength(6);
  });

  it('面 79 の想定解は面 78 の固定部品と同じ座標(トランス・ダイオード・1000 µF)', () => {
    const fixed = getStage(78).fixedParts.filter((p) => ['xf1', 'd1', 'd2', 'd3', 'd4', 'c1'].includes(p.id));
    const ref = getStage(79).reference.parts;
    for (const p of fixed) {
      expect(ref.some((q) => q.type === p.type && q.x === p.x && q.y === p.y && q.rot === p.rot && q.value === p.value), p.id).toBe(true);
    }
  });
});

describe('通ってはいけない盤面(面 78・79)', () => {
  it('面 78: ツェナーだけ(470 Ω)は切り替え後に落ちて不合格(前 5.106 V・後 1.746 V・リップル 3.384 V)', () => {
    const stage = withoutKit(getStage(78));
    const b = zenerOnly(stage, 470);
    const v = waveOut(stage, b);
    near(meanOf(slice(v, 1000, 1400)), 5.106);
    near(meanOf(slice(v, 2000, 3000)), 1.746);
    near(rippleOf(slice(v, 500)), 3.384, 0.02);
    fails(stage, b);
  });

  it('面 78: ツェナーだけで抵抗を 47 Ω に下げても平均 5.160 V(目標より 17% 高い)で不合格', () => {
    const stage = withoutKit(getStage(78));
    const b = zenerOnly(stage, 47);
    near(stats(waveOut(stage, b)).mean, 5.16);
    fails(stage, b);
  });

  it('面 79: ダイオードなし(面 78 と同じ)は平均 4.405 V で不合格', () => {
    const stage = getStage(79);
    const sol = solution(stage);
    const b: BoardState = { ...dropParts(sol, ['p8']), wires: [...sol.wires, w('x1', [15, 7], [15, 9])] };
    near(stats(waveOut(stage, b)).mean, 4.405);
    fails(stage, b);
  });

  it('面 79: ツェナー 6.2 V でダイオードなしは平均 5.502 V で不合格', () => {
    const stage = withoutKit(getStage(79));
    const sol = solution(stage);
    const noDiode: BoardState = { ...dropParts(sol, ['p8']), wires: [...sol.wires, w('x1', [15, 7], [15, 9])] };
    const b = mapParts(noDiode, 'p9', (p) => ({ ...p, value: 6.2 }));
    near(stats(waveOut(stage, b)).mean, 5.502);
    fails(stage, b);
  });

  it('面 79: 20:1 は平均 3.224 V・リップル 1.429 V で不合格', () => {
    const stage = getStage(79);
    const b = mapParts(solution(stage), 'p1', (p) => ({ ...p, value: 20 }));
    const s = stats(waveOut(stage, b));
    near(s.mean, 3.224);
    near(s.ripple, 1.429, 0.02);
    fails(stage, b);
  });

  it('面 79: ツェナーだけ(47 Ω)は平均 5.160 V だがリップル 0.112 V で不合格', () => {
    const stage = withoutKit(getStage(79));
    const b = zenerOnly(stage, 47);
    const s = stats(waveOut(stage, b));
    near(s.mean, 5.16);
    near(s.ripple, 0.112, 0.05);
    fails(stage, b);
  });
});
