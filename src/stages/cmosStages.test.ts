// 論理の面 65〜67(T115): FET のスイッチと CMOS の NOT・NAND。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { logicBit } from '../judge/judge';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { getTarget } from './target';
import { isFreeStage } from './types';
import type { StageDef } from './types';
import { displayNo } from './worlds';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);
const wire = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const without = (board: BoardState, ...ids: string[]): BoardState => ({ ...board, parts: board.parts.filter((p) => !ids.includes(p.id)) });
const fails = (stage: StageDef, board: BoardState, label: string): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues, label).toEqual([]);
  expect(ev.judge?.passed, label).toBe(false);
};

describe('論理の面 65〜67 の想定解', () => {
  it('面 65: FET(N)のローサイドスイッチ。t = 0.25 s で OUT 0.019 V・LED 18.62 mA、0.75 s で 3.000 V', () => {
    const stage = getStage(65);
    expect(isFreeStage(stage)).toBe(false);
    const ev = evaluateBoard(stage, solution(stage));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    expect(ev.burned).toEqual([]);
    if (!ev.sim || !ev.pointNodes) throw new Error('シミュレーション結果がない');
    const sim = ev.sim;
    const out = sim.voltages[ev.pointNodes['11,6']];
    const at = (t: number) => sim.times.reduce((b, x, n) => (Math.abs(x - t) < Math.abs(sim.times[b] - t) ? n : b), 0);
    expect(out[at(0.25)]).toBeCloseTo(0.019, 2);
    expect(out[at(0.75)]).toBeCloseTo(3, 2);
    expect(sim.currents.d1[at(0.25)] * 1000).toBeCloseTo(18.62, 1);
    expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
  });

  it('面 65: FET を置かないと不合格', () => {
    const s = getStage(65);
    fails(s, without(solution(s), 'p1'), 'FET なし');
  });

  const WANT: Record<number, number[]> = { 66: [0, 0, 5, 5], 67: [0, 5, 5, 5] };
  const BITS: Record<number, number[]> = { 66: [0, 0, 1, 1], 67: [0, 1, 1, 1] };
  for (const id of [66, 67]) {
    it(`面 ${id}: 想定解は合格・星 3 つ・焼けなし・OUT が試作と一致し、想定の出力が rows と合う`, () => {
      const stage = getStage(id);
      expect(isFreeStage(stage)).toBe(id === 67);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
      expect(ev.burned).toEqual([]);
      const v = ev.judge?.logic?.map((r) => r[0].v) ?? [];
      WANT[id].forEach((e, i) => expect(v[i], `面 ${id} 行 ${i + 1}`).toBeCloseTo(e, 1));
      expect((getTarget(stage).logicLevels ?? []).map((r) => logicBit(r[0]))).toEqual(BITS[id]);
    });
  }

  it('面 65・66 は FET(N)・FET(P)の初登場、表示は 62〜64 番目', () => {
    expect(getStage(65).debut).toEqual({ nmos: 1 });
    expect(getStage(66).debut).toEqual({ pmos: 1 });
    expect([65, 66, 67].map((id) => displayNo(id))).toEqual([62, 63, 64]);
  });
});

describe('通ってはいけない盤面(面 66・67)', () => {
  it('面 66: FET(N)だけでは、OUT を引き上げるものがなく不合格', () => {
    const s = getStage(66);
    fails(s, without(solution(s), 'p1'), 'N だけ');
  });

  it('面 67: P も N も並列にすると不合格(電池がショート)', () => {
    const s = getStage(67);
    const b = solution(s);
    const parallel: BoardState = {
      parts: b.parts,
      wires: [
        ...b.wires.filter((w) => !(w.from.x === 8 && w.from.y === 9)),
        wire('x1', [8, 9], [9, 9]),
        wire('x2', [9, 9], [9, 12]),
        wire('x3', [8, 10], [10, 10]),
        wire('x4', [10, 10], [10, 7]),
        wire('x5', [10, 7], [9, 7]),
      ],
    };
    fails(s, parallel, '並列');
    const v = evaluateBoard(s, parallel).judge?.logic?.map((r) => r[0].v) ?? [];
    expect(v[1]).toBeCloseTo(2.381, 1); // 10 のとき P も N も開いて、電池が GND へショートする
  });

  it('面 67: FET(P)が 1 個だけだと不合格(A のときしか引き上げない)', () => {
    const s = getStage(67);
    const b = solution(s);
    fails(s, without(b, 'p2'), 'P 1 個');
  });
});
