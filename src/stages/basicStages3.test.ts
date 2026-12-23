// 面 id 146〜148(ステージ 21・44・49)(T378): 想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.75-basics-and-ics.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { expectReference, variant } from './moreStagesFixture';
import type { Opt } from './moreStagesFixture';
import type { StageDef } from './types';

/** 組み方を評価し、誤差を相対 1% で確かめる(合否も)。 */
function check(st: StageDef, o: Opt, error: number, ok: boolean): void {
  const ev = evaluateBoard(st, variant(st, o));
  expect(ev.issues).toEqual([]);
  const e = ev.judge?.error ?? NaN;
  expect(Math.abs(e - error)).toBeLessThanOrEqual(error * 0.01);
  expect(ev.judge?.passed).toBe(ok);
}

describe('面 id 146(ステージ 21)揺れだけ通す', () => {
  const st = getStage(146);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { set: { p1: { value: 1e-6 } } }, 0.2646, false);
    check(st, { set: { p1: { value: 1e-4 } } }, 0.7266, false);
    check(st, { set: { p2: { value: 100000 } } }, 0.7266, false);
    check(st, { drop: ['p1'], w: ['5,7 7,7'] }, 1.5168, false); // コンデンサを配線に
    check(st, { drop: ['p2'] }, 1.5169, false); // 抵抗なし
    // コンデンサと抵抗を逆
    check(st, { drop: ['p1', 'p2'], add: ['p1 resistor 5 7 0 10000', 'p2 capacitor 10 7 90 0.00001'] }, 1.555, false);
  });
});

describe('面 id 147(ステージ 44)逆さに 3 倍', () => {
  const st = getStage(147);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { set: { p2: { value: 4700 } } }, 0.3987, false); // 入力側
    check(st, { set: { p2: { value: 30000 } } }, 0.2357, false);
    check(st, { set: { p3: { value: 4700 } } }, 0.2982, false); // 出力側
    check(st, { set: { p3: { value: 10000 } } }, 0.2357, false);
    // 非反転: + に信号、− に入力側の抵抗を GND から
    check(
      st,
      { dw: ['2,4 4,4', '2,10 2,4', '8,6 8,12'], w: ['2,10 2,6 8,6', '4,4 3,4 3,12'] },
      0.825,
      false,
    );
    check(st, { drop: ['p3'], w: ['8,2 10,2'] }, 0.3536, false); // 戻しを配線に
    check(st, { drop: ['p1'] }, 0.4714, false); // オペアンプなし
  });
});

describe('面 id 148(ステージ 49)どちらが高い?', () => {
  const st = getStage(148);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    for (const id of ['p1', 'p2']) {
      for (const value of [4700, 22000]) {
        const ev = evaluateBoard(st, variant(st, { set: { [id]: { value } } }));
        expect(ev.issues).toEqual([]);
        expect(ev.judge?.passed).toBe(false);
        expect(ev.judge?.error).toBeGreaterThan(0.4243 * 0.99);
        expect(ev.judge?.error).toBeLessThan(0.4359 * 1.01);
      }
    }
    // + と − を逆
    check(st, { dw: ['3,5 7,5', '5,7 7,7'], w: ['3,5 4,5 4,9 7,9 7,7', '5,7 5,5 7,5'] }, 1.0, false);
    // 分圧もオペアンプもなしで、入力を OUT へ直結
    check(st, { drop: ['p1', 'p2', 'p3'], w: ['5,7 8,7 8,6 10,6'] }, 0.4554, false);
  });
  it('2 本とも 4.7 kΩ は合格(比が同じ別解)', () => {
    const ev = evaluateBoard(st, variant(st, { set: { p1: { value: 4700 }, p2: { value: 4700 } } }));
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.warnings).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
  });
});
