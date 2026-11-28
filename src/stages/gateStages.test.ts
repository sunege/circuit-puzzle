// 論理の面 68〜71(T117): NAND で XOR・SR ラッチ・半加算器・全加算器。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { logicBit } from '../judge/judge';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { getTarget } from './target';
import { isFreeStage } from './types';
import type { StageDef } from './types';
import { displayNo } from './worlds';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const fails = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(false);
};
const volts = (stage: StageDef, board: BoardState): number[][] => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  return (ev.judge?.logic ?? []).map((r) => r.map((c) => c.v));
};
const partOf = (b: BoardState, id: string): PlacedPart => {
  const p = b.parts.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};

const WANT: Record<number, number[][]> = {
  68: [[0], [5], [5], [0]],
  69: [[5, 0], [5, 0], [0, 5], [0, 5]],
  70: [[0, 5], [5, 0], [5, 0], [0, 0]],
  71: [[5, 5], [0, 5], [0, 5], [5, 0], [0, 5], [5, 0], [5, 0], [0, 0]],
};

describe('論理の面 68〜71 の想定解', () => {
  for (const id of [68, 69, 70, 71]) {
    it(`面 ${id}: 想定解は合格・星 3 つ・焼けなし・警告なし、電圧が試作と一致し、想定の出力が rows と合う`, () => {
      const stage = getStage(id);
      expect(isFreeStage(stage)).toBe(id === 71);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      expect(ev.burned).toEqual([]);
      const v = ev.judge?.logic?.map((r) => r.map((c) => c.v)) ?? [];
      WANT[id].forEach((row, i) => row.forEach((e, j) => expect(v[i][j], `面 ${id} 行 ${i + 1} 列 ${j + 1}`).toBeCloseTo(e, 1)));
      const bits = (getTarget(stage).logicLevels ?? []).map((r) => r.map((x) => logicBit(x)));
      expect(bits).toEqual(WANT[id].map((r) => r.map((x) => (x > 2.5 ? 1 : 0))));
    });
  }

  it('面 68・70 は NAND・XOR の初登場で、表示は 65・67 番目。', () => {
    expect(getStage(68).debut).toEqual({ gateNand: 4 });
    expect(getStage(70).debut).toEqual({ gateXor: 1 });
    expect([68, 69, 70, 71].map((id) => displayNo(id))).toEqual([65, 66, 67, 68]);
  });

  it('面 69: 同じ入力 1・1 でも Q が 1 のときと 0 のときがあり(覚えている)、固定のスイッチはタイミングを持つ', () => {
    const stage = getStage(69);
    const rows = stage.judge.type === 'logic' ? stage.judge.rows : [];
    expect(rows.filter((r) => r.in[0] === 1 && r.in[1] === 1).map((r) => r.out[0])).toEqual([1, 0]);
    expect(partOf(solution(stage), 's1').timing).toEqual({ start: 0, flips: [0.3, 0.6] });
    expect(partOf(solution(stage), 's2').timing).toEqual({ start: 0, flips: [1.3, 1.6] });
  });
});

describe('通ってはいけない盤面(面 68〜71)', () => {
  it('面 68: NAND 2 個の AND は不合格(5・0・0・0 V)', () => {
    const s = getStage(68);
    const b = solution(s);
    const and: BoardState = {
      parts: [partOf(b, 'p1'), { id: 'p4', type: 'gateNand', x: 11, y: 5, rot: 0 }],
      wires: [
        w('x1', [2, 9], [2, 4]), w('x2', [2, 4], [5, 4]), w('x3', [4, 9], [4, 6]), w('x4', [4, 6], [5, 6]),
        w('x5', [8, 5], [9, 5]), w('x6', [9, 5], [9, 4]), w('x7', [9, 4], [11, 4]), w('x8', [9, 5], [9, 6]), w('x9', [9, 6], [11, 6]),
        w('x10', [14, 5], [19, 5]),
      ],
    };
    fails(s, and, 'AND');
    volts(s, and).forEach((r, i) => expect(r[0]).toBeCloseTo([5, 0, 0, 0][i], 1));
  });

  it('面 69: 交差しない(Q = NAND(S̄, R̄))と、2 行目と 4 行目が外れて不合格', () => {
    const s = getStage(69);
    const b = solution(s);
    const noCross: BoardState = {
      parts: b.parts,
      wires: [...b.wires.filter((x) => !(x.from.x === 13 && x.from.y === 5) && !(x.from.x === 8 && x.from.y === 5) && !(x.from.x === 8 && x.from.y === 4)),
        w('y1', [5, 7], [5, 4]), w('y2', [5, 4], [9, 4])],
    };
    fails(s, noCross, '交差なし');
  });

  it('面 70: C を NAND(A, B) のままにすると逆になって不合格', () => {
    const s = getStage(70);
    const b = solution(s);
    const direct: BoardState = {
      parts: b.parts.filter((p) => p.id !== 'p3'),
      wires: [...b.wires.filter((x) => x.from.x !== 14 && x.from.x !== 10 && x.from.x !== 11), w('y1', [9, 7], [15, 7])],
    };
    fails(s, direct, 'C が NAND');
  });

  it('面 71: Cout を半加算器のまま(AND(A, B))にすると不合格', () => {
    const s = getStage(71);
    const b = solution(s);
    const half: BoardState = {
      parts: b.parts.filter((p) => p.id !== 'p4' && p.id !== 'p5'),
      wires: [...b.wires.filter((x) => x.from.x < 13 || x.from.x === 18).filter((x) => !(x.from.x === 18 && x.from.y !== 2))],
    };
    expect(volts(s, half).length).toBe(8);
    fails(s, half, '半加算器のまま');
  });
});
