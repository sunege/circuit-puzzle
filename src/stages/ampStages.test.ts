// 増幅の面 50〜54(T111): 想定解の合格・測定値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { isFreeStage } from './types';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);
const fixedOnly = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, { parts: [], wires: [] });
const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const part = (id: string, type: PlacedPart['type'], x: number, y: number, rot: PlacedPart['rot'], value?: number): PlacedPart => ({
  id, type, x, y, rot, ...(value === undefined ? {} : { value }),
});
const without = (board: BoardState, ...ids: string[]): BoardState => ({ ...board, parts: board.parts.filter((p) => !ids.includes(p.id)) });
const withValues = (board: BoardState, values: Record<string, number>): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id in values ? { ...p, value: values[p.id] } : p)),
});
const add = (board: BoardState, parts: PlacedPart[], wires: Wire[]): BoardState => ({
  ...board,
  parts: [...board.parts, ...parts],
  wires: [...board.wires, ...wires],
});

/** 判定区間の OUT の最小・最大。 */
function outRange(stage: StageDef, board: BoardState): [number, number] {
  const ev = evaluateBoard(stage, board);
  const m = stage.markers[0];
  const node = ev.pointNodes?.[`${m.x},${m.y}`];
  if (node === undefined || !ev.sim) throw new Error('OUT が読めません');
  const dt = stage.dtS ?? 1e-3;
  const fromS = stage.judge.type === 'waveform' ? (stage.judge.fromS ?? 0) : 0;
  const v = ev.sim.voltages[node].filter((_, i) => i * dt >= fromS);
  return [Math.min(...v), Math.max(...v)];
}

const fails = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(false);
};
const passes = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(true);
};

describe('増幅の面 50〜54 の想定解', () => {
  for (const id of [50, 51, 52, 53, 54]) {
    it(`面 ${id}: 自由な面で、想定解は issues なし・passed・星 3 つ・焼けなし`, () => {
      const stage = getStage(id);
      expect(isFreeStage(stage)).toBe(true);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      expect(ev.burned).toEqual([]);
    });
  }

  it('判定区間の OUT の最小・最大が試作と一致する', () => {
    const want: [number, number, number][] = [
      [50, 3.194, 5.004],
      [51, 2.093, 5.732],
      [52, -0.307, 0.305],
      [53, -0.281, 0.279],
      [54, -0.591, 0.565],
    ];
    for (const [id, lo, hi] of want) {
      const [a, b] = outRange(getStage(id), solution(getStage(id)));
      expect(a, `面 ${id} 最小`).toBeCloseTo(lo, 2);
      expect(b, `面 ${id} 最大`).toBeCloseTo(hi, 2);
    }
  });
});

describe('面 50「動作点を決める」', () => {
  const stage = getStage(50);
  const sol = solution(stage);
  it('通らない: 47k/10k・33k/10k・43k/10k・36k/10k・分圧なし', () => {
    for (const r of [47000, 33000, 43000, 36000]) fails(stage, withValues(sol, { p1: r }), `${r} Ω / 10 kΩ`);
    fails(stage, fixedOnly(stage), '分圧なし');
  });
});

describe('面 51「弱い信号で重い負荷を動かす」', () => {
  const stage = getStage(51);
  it('通らない: IN と OUT を線でつなぐ(OUT 0.27〜0.64 V)', () => {
    const board = add(fixedOnly(stage), [], [wire('w1', [4, 4], [10, 8])]);
    fails(stage, board, '線でつなぐ');
    const [a, b] = outRange(stage, board);
    expect(a).toBeCloseTo(0.273, 2);
    expect(b).toBeCloseTo(0.636, 2);
  });
});

describe('面 52「直流を切って交流だけ通す」', () => {
  const stage = getStage(52);
  const sol = solution(stage);
  it('通らない: 入力・出力のコンデンサなし、1 µF ×2、1 µF と 10 µF、100 µF ×2', () => {
    fails(stage, add(without(sol, 'p1'), [], [wire('x1', [2, 6], [4, 6])]), '入力のコンデンサなし');
    fails(stage, add(without(sol, 'p2'), [], [wire('x1', [8, 5], [10, 5])]), '出力のコンデンサなし');
    fails(stage, withValues(sol, { p1: 1e-6, p2: 1e-6 }), '1 µF ×2');
    fails(stage, withValues(sol, { p1: 1e-6, p2: 1e-5 }), '1 µF と 10 µF');
    fails(stage, withValues(sol, { p1: 1e-4, p2: 1e-4 }), '100 µF ×2');
  });
});

describe('面 53「倍率を上げる」', () => {
  const stage = getStage(53);
  const sol = solution(stage);
  // エミッタの抵抗を 1 本だけ(p2・p3 とつなぎ線を外す)
  const single = (r: number): BoardState => {
    const base = without(sol, 'p1', 'p2', 'p3');
    const keep = sol.wires.filter((w) => !(w.from.x === 8 && (w.from.y === 7 || w.from.y === 10)));
    return { ...base, parts: [...base.parts, part('p1', 'resistor', 8, 8, 90, r)], wires: [...keep, wire('x1', [8, 7], [8, 8]), wire('x2', [8, 10], [8, 12])] };
  };
  it('通らない: 1 kΩ だけ・470 Ω だけ・コンデンサなし・10 µF・1000 µF・220+820', () => {
    fails(stage, single(1000), '1 kΩ だけ');
    fails(stage, single(470), '470 Ω だけ');
    fails(stage, { ...without(sol, 'p3'), wires: sol.wires.filter((w) => !(w.from.x === 8 && w.from.y === 10 && w.to.x === 9)) }, '470+470 でコンデンサなし');
    fails(stage, withValues(sol, { p3: 1e-5 }), '10 µF');
    fails(stage, withValues(sol, { p3: 1e-3 }), '1000 µF');
    fails(stage, withValues(sol, { p1: 220, p2: 820 }), '220+820');
  });
  it('近い値は通る: 470+510・510+470・430+560', () => {
    for (const [a, b] of [[470, 510], [510, 470], [430, 560]]) passes(stage, withValues(sol, { p1: a, p2: b }), `${a}+${b}`);
  });
});

describe('面 54「2 段で大きく」', () => {
  const stage = getStage(54);
  const sol = solution(stage);
  const noBypassWires = sol.wires.filter((w) => !(w.from.x === 14 && w.from.y === 10 && w.to.x === 13));
  it('通らない: 1 段だけ・2 段目のエミッタが 1 kΩ だけ・2 段目のエミッタにコンデンサなし', () => {
    const oneStage = add(
      fixedOnly(stage),
      [part('p1', 'capacitor', 8, 5, 0, 1e-5)],
      [wire('x1', [10, 5], [16, 5]), wire('x2', [16, 5], [16, 8]), wire('x3', [16, 8], [15, 8])],
    );
    fails(stage, oneStage, '1 段だけ');
    fails(stage, { ...without(sol, 'p8'), wires: noBypassWires }, 'コンデンサなし');
    const onlyOne: BoardState = {
      ...without(sol, 'p6', 'p7', 'p8'),
      parts: [...without(sol, 'p6', 'p7', 'p8').parts, part('p6', 'resistor', 14, 8, 90, 1000)],
      wires: [...noBypassWires, wire('x9', [14, 10], [14, 12])],
    };
    fails(stage, onlyOne, 'エミッタ 1 kΩ だけ');
  });
});
