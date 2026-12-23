// 面 id 149・68・131・70・71(ステージ 82〜86)(T380): 基本ゲートで組む論理の面の想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.75-basics-and-ics.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { PlacedPart } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, expectReference } from './moreStagesFixture';
import { displayNo } from './worlds';

/** 並びを全部返す。 */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** 想定解の部品 1 つを、同じ場所の別の部品に替える。 */
const swap = (id: string, type: string, x: number, y: number): { drop: string[]; add: string[] } => ({
  drop: [id],
  add: [`${id} ${type} ${x} ${y} 0`],
});

describe('基本ゲートの面の並びと部品', () => {
  it('id 149・68・131・70・71 は表示の 82〜86 番目', () => {
    expect([149, 68, 131, 70, 71].map((id) => displayNo(id))).toEqual([82, 83, 84, 85, 86]);
  });

  it('id 149 は AND・OR・NOT の初登場', () => {
    expect(getStage(149).debut).toEqual({ gateAnd: 1, gateOr: 1, gateNot: 1 });
  });

  it.each([149, 68, 131, 70, 71])('id %i: 想定解は合格・警告なし、空の盤は不合格', (id) => {
    expectReference(getStage(id));
  });

  it.each([
    [149, 2],
    [68, 6],
    [131, 24],
    [70, 2],
    [71, 120],
  ])('id %i: 部品を置く順を変えても合格(%i 通り)', (id, count) => {
    const stage = getStage(id);
    const orders = permutations<PlacedPart>(stage.reference.parts);
    expect(orders).toHaveLength(count);
    for (const parts of orders) {
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, { parts, wires: stage.reference.wires }, stage.fixedWires));
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.judge?.passed, parts.map((p) => p.id).join(' ')).toBe(true);
    }
  });
});

describe('id 149(ステージ 82)A だけ 1', () => {
  const st = getStage(149);
  it('通らない組み方', () => {
    check(st, { drop: ['p1'], w: ['5,7 8,7'] }, 0.5, false); // NOT なし
    check(st, { dw: ['2,4 10,4', '4,7 5,7'], w: ['2,4 5,4 5,7', '4,7 4,3 10,3 10,4'] }, 0.5, false); // A の方を逆にする
    check(st, swap('p2', 'gateOr', 10, 5), 0.5, false); // AND を OR に
    check(st, { only: [], onlyW: ['2,9 2,5 15,5'] }, 0.25, false); // A を直接
  });
});

describe('id 68(ステージ 83)ちがうときだけ 1', () => {
  const st = getStage(68);
  it('通らない組み方', () => {
    check(st, { only: ['p1 gateOr 7 3 0'], onlyW: ['2,9 2,2 7,2', '4,9 4,4 7,4', '10,3 19,3 19,5'] }, 0.25, false); // OR だけ
    check(st, { only: ['p2 gateNand 7 8 0'], onlyW: ['2,9 2,7 7,7', '4,9 7,9', '10,8 17,8 17,5 19,5'] }, 0.25, false); // NAND だけ
    check(st, swap('p3', 'gateOr', 13, 5), 0.5, false); // 最後を OR
    check(st, swap('p2', 'gateAnd', 7, 8), 0.75, false); // NAND を AND
  });
});

describe('id 131(ステージ 84)どちらを通す?', () => {
  const st = getStage(131);
  it('通らない組み方', () => {
    check(st, { drop: ['p1'], w: ['7,7 10,7'] }, 0.375, false); // S を逆にしない
    check(st, swap('p4', 'gateAnd', 18, 5), 0.5, false); // 最後を AND
    check(st, swap('p4', 'gateNand', 18, 5), 0.5, false); // 最後を NAND
  });
  it('合格(別解): 門も最後も NAND', () => {
    const all = { drop: ['p2', 'p3', 'p4'], add: ['p2 gateNand 12 3 0', 'p3 gateNand 12 8 0', 'p4 gateNand 18 5 0'] };
    check(st, all, 0, true);
  });
});

describe('id 70(ステージ 85)1 けたの足し算', () => {
  const st = getStage(70);
  it('通らない組み方', () => {
    check(st, swap('p1', 'gateOr', 8, 2), 0.125, false); // S を OR に
    check(st, swap('p2', 'gateNand', 8, 7), 0.5, false); // C を NAND に
  });
});

describe('id 71(ステージ 86)3 つを足す', () => {
  const st = getStage(71);
  it('通らない組み方', () => {
    check(st, swap('p5', 'gateAnd', 16, 10), 0.25, false); // 最後を AND
    check(st, { drop: ['p4', 'p5'], w: ['11,10 19,10'] }, 0.125, false); // けた上がりが AND 1 個
    check(st, swap('p2', 'gateOr', 14, 2), 0.125, false); // 2 段目を OR
  });
  it('合格(別解): 最後を XOR', () => {
    check(st, swap('p5', 'gateXor', 16, 10), 0, true);
  });
});
