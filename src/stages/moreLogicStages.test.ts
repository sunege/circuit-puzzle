// 面 id 132・133(ステージ 88・89)(T383): ラッチの集積回路で組む面の想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.75-basics-and-ics.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { PlacedPart } from '../board/model';
import { boardCost } from './cost';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, expectReference, risingCrossings, variant, wave } from './moreStagesFixture';
import type { Opt } from './moreStagesFixture';

/** 並びを全部返す。 */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

describe('ラッチの面の部品と並び順', () => {
  it('id 132 は SR ラッチ、id 133 は D ラッチの初登場', () => {
    expect(getStage(132).debut).toEqual({ srLatch: 1 });
    expect(getStage(133).debut).toEqual({ dLatch: 2 });
  });

  it.each([
    [132, 24],
    [133, 6],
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

describe('面 id 132(ステージ 88)今の値を覚える', () => {
  const st = getStage(132);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p1'], w: ['2,8 8,8'] }, 0.25, false); // D を逆にしない
    check(st, { only: [], onlyW: ['2,12 2,4 17,4'] }, 0.1667, false); // D を Q に直接
    check(st, { dw: ['16,4 17,4'], w: ['16,6 17,6'] }, 1.0, false); // Q̄ を出す
    check(st, { drop: ['p4'], dw: ['16,4 17,4'], w: ['11,3 17,3 17,4'] }, 0.75, false); // ラッチなし(S̄ を出す)
    check(st, { drop: ['p2', 'p3'], add: ['p2 gateAnd 8 3 0', 'p3 gateAnd 8 9 0'] }, 0.75, false); // NAND を 2 個とも AND
  });
  it('別解: NOT の代わりに S̄ を使う(NAND 2 個 + SR ラッチ、コスト 120)', () => {
    const o: Opt = { drop: ['p1'], w: ['11,3 11,7 8,7 8,8'] };
    check(st, o, 0, true);
    expect(boardCost(variant(st, o))).toBe(120);
  });
});

describe('面 id 133(ステージ 89)2 回で 1 回', () => {
  const st = getStage(133);
  const ck = '2,9 2,8 7,8';
  const q = '16,3 19,3';
  const toD2 = '10,3 13,3';
  const toD1 = '16,5 17,5 17,1 5,1 5,3 7,3';

  it('想定解', () => expectReference(st));
  it('Q の周期は CK の 2 倍(CK 2 Hz = 0.5 s、Q は 1 s)', () => {
    const ev = evaluateBoard(st, variant(st));
    const qv = wave(ev, '19,3');
    const ckv = wave(ev, '2,9');
    const qUp = risingCrossings(st, qv, 2.5, 0, 2);
    const ckUp = risingCrossings(st, ckv, 2.5, 0, 2);
    expect(ckUp.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < ckUp.length; i++) expect(ckUp[i] - ckUp[i - 1]).toBeCloseTo(0.5, 1);
    expect(qUp.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < qUp.length; i++) expect(qUp[i] - qUp[i - 1]).toBeCloseTo(1.0, 1);
    // Q が入れかわる(上がる・下がる)のは、CK が 1 → 0 になった直後だけ(0.25・0.75・1.25・1.75 s)
    const dt = st.dtS ?? 1e-3;
    const falls = (v: Float64Array): number[] => {
      const out: number[] = [];
      for (let n = 1; n < v.length; n++) if (v[n - 1] >= 2.5 && v[n] < 2.5) out.push(n * dt);
      return out;
    };
    const ckDown = falls(ckv);
    const qDown = falls(qv);
    expect(ckDown.length).toBeGreaterThanOrEqual(3);
    for (const t of [...qUp, ...qDown]) expect(ckDown.some((c) => t >= c && t - c < 0.02)).toBe(true);
    // CK の立ち下がりのたびに Q が入れかわる(上がる + 下がる = 立ち下がりの数)
    expect(qUp.length + qDown.length).toBe(ckDown.length);
  });
  it('通らない組み方', () => {
    // 逆の位相(左の G に CK の逆、右の G に CK)
    check(
      st,
      {
        only: st.reference.parts.map((p) => `${p.id} ${p.type} ${p.x} ${p.y} ${p.rot}`),
        onlyW: [ck, '10,8 11,8 11,7 6,7 6,5 7,5', '5,8 5,10 12,10 12,5 13,5', toD2, toD1, q],
      },
      0.5,
      false,
    );
    // NOT なし: 左右の G に同じ CK(収束の警告が 1 件)
    const noNot = check(st, { drop: ['p3'], dw: ['10,8 12,8', '12,8 12,5', '12,5 13,5'], w: ['5,8 5,10 12,10 12,5 13,5'] }, 0.5, false);
    expect(noNot.sim?.warnings.length).toBe(1);
    // ラッチ 1 個(Q̄ を D へ戻す。回り続けるので警告が 1 件)
    const single = check(st, { only: ['p1 dLatch 7 4 0'], onlyW: ['2,9 2,5 7,5', '10,5 11,5 11,1 5,1 5,3 7,3', '10,3 19,3'] }, 0.5, false);
    expect(single.sim?.warnings.length).toBe(1);
    check(st, { dw: ['16,5 17,5'], w: ['17,3 17,5'] }, 0.5, false); // Q を D へ戻す
    check(st, { only: [], onlyW: ['2,9 2,3 19,3'] }, 0.5, false); // CK を Q に直接
    check(st, { dw: [q], w: ['11,3 11,2 19,2 19,3'] }, 0.5, false); // 左のラッチの Q を出す
  });
});
