// トランスの面 72〜74(T190): 想定解の数値(T188 と同じ回路)と、通らない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { displayNo, worldOf } from './worlds';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const partOf = (b: BoardState, id: string): PlacedPart => {
  const p = b.parts.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
/** 配線を差し替える(wires のうち id が keys にあるものを除き、足す)。 */
const rewire = (b: BoardState, drop: string[], add: Wire[]): BoardState => ({ ...b, wires: [...b.wires.filter((x) => !drop.includes(x.id)), ...add] });
/** 二次を逆に: s2(8,9)を OUT(12,6)へ、s1(8,7)を GND へ(面 72・73)。 */
const REVERSED: Wire[] = [w('x1', [8, 9], [10, 9]), w('x2', [10, 9], [10, 6]), w('x3', [10, 6], [12, 6]), w('x4', [8, 7], [9, 7]), w('x5', [9, 7], [9, 12])];
/** 面のプローブごとの電圧波形。 */
function waves(stage: StageDef, board: BoardState): Record<string, number[]> {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  const out: Record<string, number[]> = {};
  const labels = stage.probes.map((p) => p.label);
  ev.probes.slice(0, labels.length).forEach((pr, i) => {
    if (pr.kind === 'voltage' && ev.sim) out[labels[i]] = Array.from(ev.sim.voltages[pr.node]);
  });
  return out;
}
const near = (actual: number, want: number, tol = 0.005): void => {
  expect(Math.abs(actual - want), `${actual} vs ${want}`).toBeLessThanOrEqual(Math.abs(want) * tol);
};
const stat = (v: number[]): { max: number; min: number } => ({ max: Math.max(...v), min: Math.min(...v) });
const fails = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};

describe('トランスの面 72〜74 の想定解', () => {
  for (const id of [72, 73, 74]) {
    it(`面 ${id}: 想定解は合格・焼けなし・警告なし`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.burned).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('面 72: 最大 13.828 V・最小 −14.415 V、ステップ 42 で 13.717 V', () => {
    const stage = getStage(72);
    const v = waves(stage, solution(stage)).OUT;
    const { max, min } = stat(v);
    near(max, 13.828);
    near(min, -14.415);
    near(v[42], 13.717);
  });

  it('面 73: 0 s で 7.303 V、0.1 s で 2.979 V、0.25 s で −6.546 V、0.5 s で 6.624 V、0.75 s で −6.616 V', () => {
    const stage = getStage(73);
    const v = waves(stage, solution(stage)).OUT;
    near(v[0], 7.303);
    near(v[100], 2.979);
    near(v[250], -6.546);
    near(v[500], 6.624);
    near(v[750], -6.616);
  });

  it('面 74: OUT1 は 13.828 / −14.415 V、OUT2 は 7.218 / −6.924 V、ステップ 42 で OUT1 13.717 V・OUT2 −6.868 V', () => {
    const stage = getStage(74);
    const v = waves(stage, solution(stage));
    near(stat(v.OUT1).max, 13.828);
    near(stat(v.OUT1).min, -14.415);
    near(stat(v.OUT2).max, 7.218);
    near(stat(v.OUT2).min, -6.924);
    near(v.OUT1[42], 13.717);
    near(v.OUT2[42], -6.868);
  });

  it('設定: 面 72・73・74 の支給と上限、表示は 69〜71 番目でワールド 9', () => {
    expect(getStage(72).debut).toEqual({ 'transformer:10': 1 });
    expect(getStage(73).debut).toEqual({ 'transformer:1': 1 });
    expect(getStage(74).debut).toEqual({ 'transformer:20': 1 });
    expect([72, 73, 74].map((id) => getStage(id).kit)).toEqual([
      { transformer: { count: 2, values: [10, 20] } },
      { transformer: { count: 2, values: [1, 10] } },
      { transformer: { count: 3, values: [5, 10, 20] }, diode: { count: 1 } },
    ]);
    expect([72, 73, 74].map((id) => displayNo(id))).toEqual([69, 70, 71]);
    expect(worldOf(72)?.title).toBe('電源アダプタ');
    for (const id of [72, 74]) expect(getStage(id).goal).toContain('実物のコンセントには、さわらない・つながない');
  });
});

describe('通ってはいけない盤面(面 72〜74)', () => {
  it('面 72: 二次を逆につなぐ(ステップ 42 で −13.717 V)と不合格', () => {
    const stage = getStage(72);
    const b = rewire(solution(stage), ['w3', 'w4', 'w5'], REVERSED);
    near(waves(stage, b).OUT[42], -13.717);
    fails(stage, b);
  });

  it('面 72: 5:1(最大 27.49 V)は不合格', () => {
    const stage = getStage(72);
    const sol = solution(stage);
    const b: BoardState = { ...sol, parts: sol.parts.map((p) => (p.id === 'p1' ? { ...p, value: 5 } : p)) };
    const ev = evaluateBoard(stage, b); // 部品セットに 5:1 はないので値は拒まれる
    expect(ev.issues.length).toBeGreaterThan(0);
    const free = withoutKit(stage);
    near(stat(waves(free, b).OUT).max, 27.49);
    fails(free, b);
  });

  it('面 73: 二次を逆につなぐ(0 s で −7.303 V)と不合格、2:1(0 s で 4.220 V)も不合格', () => {
    const stage = getStage(73);
    const rev = rewire(solution(stage), ['w3', 'w4', 'w5'], REVERSED);
    near(waves(stage, rev).OUT[0], -7.303);
    fails(stage, rev);
    const sol = solution(stage);
    const two: BoardState = { ...sol, parts: sol.parts.map((p) => (p.id === 'p1' ? { ...p, value: 2 } : p)) };
    const free = withoutKit(stage);
    near(waves(free, two).OUT[0], 4.22);
    fails(free, two);
  });

  it('面 74: OUT2 の 20:1 を同じ向きにつなぐ(ステップ 42 で OUT2 +6.868 V)と不合格', () => {
    const stage = getStage(74);
    // 20:1 の s1(7,9)を OUT2 へ、s2(7,11)を GND へ
    const b = rewire(solution(stage), ['w9', 'w10', 'w11', 'w12', 'w13'], [
      w('x1', [7, 9], [12, 9]), w('x2', [12, 9], [14, 9]), w('x3', [7, 11], [10, 11]), w('x4', [10, 11], [10, 14]),
    ]);
    near(waves(stage, b).OUT2[42], 6.868);
    fails(stage, b);
    expect(partOf(b, 'p2').value).toBe(20);
  });
});

