// 論理の面 60〜64(T114): 想定解の合格・真理値表と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { logicBit } from '../judge/judge';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { getTarget } from './target';
import { isFreeStage, withPlayerFixtures } from './types';
import type { StageDef } from './types';
import { displayNo } from './worlds';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);
const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const part = (id: string, type: PlacedPart['type'], x: number, y: number, rot: PlacedPart['rot'], value?: number): PlacedPart => ({
  id, type, x, y, rot, ...(value === undefined ? {} : { value }),
});
const without = (board: BoardState, ...ids: string[]): BoardState => ({ ...board, parts: board.parts.filter((p) => !ids.includes(p.id)) });
const withValues = (board: BoardState, values: Record<string, number>): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id in values ? { ...p, value: values[p.id] } : p)),
});

const WANT: Record<number, number[]> = {
  60: [4.3, 4.3, 4.3, 0],
  61: [4.545, 0.704, 0.704, 0.702],
  62: [0.205, 0.205, 4.95, 4.95],
  63: [0.205, 0.205, 0.205, 4.95],
  64: [0.41, 4.95, 4.95, 4.95],
};
const BITS: Record<number, number[]> = { 60: [1, 1, 1, 0], 61: [1, 0, 0, 0], 62: [0, 0, 1, 1], 63: [0, 0, 0, 1], 64: [0, 1, 1, 1] };

const check = (stage: StageDef, board: BoardState) => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  return ev;
};
const fails = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(false);
};

describe('論理の面 60〜64 の想定解', () => {
  for (const id of [60, 61, 62, 63, 64]) {
    it(`面 ${id}: 想定解は合格・星 3 つ・焼けなし・OUT が試作と一致し、想定の出力が rows と合う`, () => {
      const stage = getStage(id);
      expect(isFreeStage(stage)).toBe(id !== 60);
      const ev = check(stage, solution(stage));
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      expect(ev.burned).toEqual([]);
      const v = ev.judge?.logic?.map((r) => r[0].v) ?? [];
      WANT[id].forEach((e, i) => expect(v[i], `面 ${id} 行 ${i + 1}`).toBeCloseTo(e, 1));
      expect((getTarget(stage).logicLevels ?? []).map((r) => logicBit(r[0]))).toEqual(BITS[id]);
      expect(ev.judge?.logic?.every((r) => r[0].ok)).toBe(true);
    });
  }

  it('ワールド 8 は面 23 のクリアで開き、並びでは表示 57〜61 番目', () => {
    expect([60, 61, 62, 63, 64].map((id) => displayNo(id))).toEqual([57, 58, 59, 60, 61]);
    expect(getStage(62).judge).toMatchObject({ inputs: ['A'] });
  });
});

describe('通ってはいけない盤面', () => {
  it('面 60: ダイオード 1 個(A だけ)は 3 行目が 0 で不合格', () => {
    const s = getStage(60);
    fails(s, without(solution(s), 'p2'), 'ダイオード 1 個');
  });

  it('面 61: 引き上げの抵抗なし・100 kΩ は不合格', () => {
    const s = getStage(61);
    const b = solution(s);
    fails(s, without(b, 'p1'), '抵抗なし');
    fails(s, withValues(b, { p1: 100000 }), '100 kΩ');
  });

  it('面 62: ベースの抵抗なしは焼け、コレクタの抵抗なしは不合格', () => {
    const s = getStage(62);
    const b = solution(s);
    const noBase = evaluateBoard(s, withPlayerFixtures(s, { ...without(b, 'p1'), wires: [...b.wires, wire('x1', [6, 9], [8, 7])] }));
    expect(noBase.burned.length).toBeGreaterThan(0);
    fails(s, { ...without(b, 'p3'), wires: [...b.wires, wire('x2', [8, 4], [10, 4])] }, 'コレクタ抵抗なし');
  });

  it('面 63: 面 62 の回路(A だけ)は不合格', () => {
    const s = getStage(63);
    const b = solution(s);
    fails(s, without(b, 'p4'), 'B なし');
  });

  it('面 64: トランジスタを並列にすると NOR になって不合格', () => {
    const s = getStage(64);
    const b = solution(s);
    const parallel: BoardState = {
      parts: [...b.parts.filter((p) => p.id !== 'q2'), part('q2', 'npn', 7, 9, 0)],
      wires: b.wires.filter((w) => !(w.from.x === 9 && w.from.y === 6)).concat([wire('x1', [9, 6], [9, 12])]),
    };
    fails(s, parallel, '並列');
  });
});
