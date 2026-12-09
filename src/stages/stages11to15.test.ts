// 面 11〜15(T51): 想定解の合格・仕様値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import { removePart, removeWire, withFixedParts } from '../board/model';
import type { BoardState, PlacedPart } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { kitTypeTotal } from './kit';
import { withoutKit } from './kitFixture';
import { getTarget } from './target';
import { isFreeStage } from './types';
import type { StageDef } from './types';

const solution = (stage: StageDef): BoardState => withFixedParts(stage.fixedParts, stage.reference);

const withSetting = (board: BoardState, id: string, setting: number): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.id === id ? { ...p, setting } : p)),
});

const notPassed = (stage: StageDef, board: BoardState): void => {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
};

const finalOut = (stage: StageDef, board: BoardState): number => {
  const ev = evaluateBoard(stage, board);
  const probe = ev.probes[0];
  if (!ev.sim || probe.kind !== 'voltage') throw new Error('出力がありません');
  const v = ev.sim.voltages[probe.node];
  return v[v.length - 1];
};

/** 面 12 の想定解(入力 → 20 kΩ → OUT、OUT → 10 µF → GND)を、ほかの面の固定部品の上に組む。 */
function lowpassOn(stage: StageDef): BoardState {
  return withFixedParts(stage.fixedParts, getStage(12).reference);
}

describe('面 11〜15 の想定解', () => {
  for (const id of [11, 12, 13, 14, 15]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('5 面とも部品セットの面(T259)', () => {
    expect([11, 12, 13, 14, 15].map((id) => isFreeStage(getStage(id)))).toEqual([false, false, false, false, false]);
    expect([11, 12, 13, 14, 15].map((id) => getStage(id).kit !== undefined)).toEqual([true, true, true, true, true]);
    expect(kitTypeTotal(getStage(11).kit ?? {}, 'pot')).toBe(1);
    expect(kitTypeTotal(getStage(14).kit ?? {}, 'varcap')).toBe(3);
    expect(getStage(11).debut).toEqual({ 'pot:10000': 1 });
    expect(getStage(14).debut).toEqual({ 'varcap:0.0001': 1 });
  });

  it('参照コスト: 面 11 = 30、12 = 35、13 = 35、14 = 40、15 = 40', () => {
    expect([11, 12, 13, 14, 15].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([30, 35, 35, 40, 40]);
  });

  it('面 12・13・15 の信号源は 1 Hz の方形波(面 12・13 は 0〜5 V、面 15 は 0〜9 V)', () => {
    for (const [id, amp] of [[12, 2.5], [13, 2.5], [15, 4.5]] as const) {
      const src = getStage(id).fixedParts.find((p: PlacedPart) => p.type === 'acSource');
      expect(src?.params, `面 ${id}`).toEqual({ amplitude: amp, hz: 1, wave: 'square', offset: amp });
    }
  });
});

describe('面 11〜15 の仕様値', () => {
  it('面 11: OUT は 3.70 V(a = GND・b = +・setting 0.411)', () => {
    const s = getTarget(getStage(11)).samples[0];
    for (const v of s) expect(v).toBeCloseTo(3.7, 2);
  });

  it('面 12: 目標は 0〜5 V の間で、方形波よりなまっている(0.5 s 直前で 4.4 V 以上)', () => {
    const s = getTarget(getStage(12)).samples[0];
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...s)).toBeLessThanOrEqual(5);
    expect(s[49]).toBeGreaterThan(4.4); // t ≈ 0.49 s(τ = 0.2 s で 5(1 − e^−2.5) ≈ 4.59 V に近い)
    expect(s[5]).toBeLessThan(2.5); // 立ち上がりの直後はまだ低い
  });

  it('面 13: 目標のとげは上下に約 ±5 V で、切り替えの間に 0 V 近くまで戻る', () => {
    const s = getTarget(getStage(13)).samples[0];
    expect(Math.max(...s)).toBeGreaterThan(4.5);
    expect(Math.min(...s)).toBeLessThan(-4.5);
    expect(Math.abs(s[99])).toBeLessThan(0.1); // t ≈ 0.995 s(下がってから 0.5 s)
  });

  it('面 14: 目標はスイッチの 0.4 s 後(t = 0.9 s)に最終値 5 V の約 63%', () => {
    const stage = getStage(14);
    const s = getTarget(stage).samples[0];
    const at = (t: number): number => s[Math.round((t / stage.durationS) * (s.length - 1))];
    expect(Math.abs(at(0.4))).toBeLessThan(0.01);
    expect(Math.abs(at(0.9) / 5 - (1 - Math.exp(-1)))).toBeLessThan(0.02);
  });

  it('面 15: 目標は 0〜3 V の間', () => {
    const s = getTarget(getStage(15)).samples[0];
    expect(Math.min(...s)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...s)).toBeLessThanOrEqual(3.01);
    expect(Math.max(...s)).toBeGreaterThan(2.9);
  });
});

describe('面 11〜15 の通らないこと', () => {
  it('面 11: setting 0.5(4.5 V)は passed でない', () => {
    const stage = getStage(11);
    const board = withSetting(solution(stage), 'p1', 0.5);
    expect(finalOut(stage, board)).toBeCloseTo(4.5, 2);
    notPassed(stage, board);
  });

  it('面 12: 配線だけ(入力をそのまま OUT)は passed でない', () => {
    const stage = getStage(12);
    let board = removePart(removePart(solution(stage), 'p1'), 'p2');
    board = removeWire(board, 'w2');
    board = { ...board, wires: [...board.wires.filter((w) => w.id !== 'w3'), { id: 'w9', from: { x: 6, y: 7 }, to: { x: 11, y: 7 } }] };
    notPassed(stage, board);
  });

  it('面 12: 10 kΩ・10 µF(τ = 0.1 s)は passed でない', () => {
    const stage = withoutKit(getStage(12)); // 部品セットにない 10 kΩ を置くため、部品セットを外す
    const board = { ...solution(stage), parts: solution(stage).parts.map((p) => (p.id === 'p1' ? { ...p, value: 10000 } : p)) };
    notPassed(stage, board);
  });

  it('面 13: 面 12 の想定解は passed でない', () => {
    const stage = withoutKit(getStage(13)); // 面 12 の 20 kΩ・10 µF は面 13 の部品セットにない
    notPassed(stage, lowpassOn(stage));
  });

  it('面 14: setting 0.5・0.7 は passed でない', () => {
    const stage = getStage(14);
    for (const setting of [0.5, 0.7]) notPassed(stage, withSetting(solution(stage), 'p1', setting));
  });

  it('面 15: 分圧だけ(コンデンサなし)と、面 12 の想定解は passed でない', () => {
    const stage = getStage(15);
    notPassed(stage, removeWire(removePart(solution(stage), 'p3'), 'w5'));
    notPassed(stage, lowpassOn(stage));
  });
});
