// 面 id 131〜133(ステージ 75・79・80)(T342): 想定解と、通らない組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.70-more-stages.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, expectReference, risingCrossings, variant, wave } from './moreStagesFixture';

describe('面 id 131(ステージ 75)どちらを通す?', () => {
  const st = getStage(131);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p2'], w: ['9,7 12,7'] }, 0.375, false); // S を逆にしない
    check(st, { set: { p1: {} }, dw: ['5,7 5,4', '5,4 12,4', '12,7 14,7'], w: ['12,7 12,4', '5,7 5,5 13,5 13,7 14,7'] }, 0.5, false); // A と B を入れかえ
  });
});

describe('面 id 132(ステージ 79)今の値を覚える', () => {
  const st = getStage(132);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    // R̄ を D から(逆にしない)
    check(st, { dw: ['10,3 10,8', '10,8 7,8', '7,8 7,10'], w: ['2,12 2,10 7,10'] }, 0.25, false);
    check(st, { dw: ['5,12 6,12'], w: ['6,2 5,2 5,4'] }, 0.5, false); // G を使わない(D を両方へ)
    check(st, { only: [], onlyW: ['2,12 2,4 17,4'] }, 0.1667, false); // D を Q に直接
  });
});

describe('面 id 133(ステージ 80)2 回で 1 回', () => {
  const st = getStage(133);
  // ゲートは固定のものが先、置いたものが後になる(T338 の切り替えの順がないと動かない)。
  const loop = ['13,5 16,5', '24,7 24,1 3,1 3,5 6,5'];
  it('想定解', () => expectReference(st));
  it('Q の周期は CK の 2 倍(CK 2 Hz = 0.5 s、Q は 1 s)', () => {
    const ev = evaluateBoard(st, variant(st));
    const q = wave(ev, '25,5');
    const ck = wave(ev, '2,15');
    const qUp = risingCrossings(st, q, 2.5, 0, 2);
    const ckUp = risingCrossings(st, ck, 2.5, 0, 2);
    expect(ckUp.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < ckUp.length; i++) expect(ckUp[i] - ckUp[i - 1]).toBeCloseTo(0.5, 1);
    expect(qUp.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < qUp.length; i++) expect(qUp[i] - qUp[i - 1]).toBeCloseTo(1.0, 1);
    // Q が入れかわる(上がる・下がる)のは、CK が 1 → 0 になった直後だけ(0.25・0.75・1.25・1.75 s)
    const dt = st.dtS ?? 1e-3;
    const ckDown: number[] = [];
    for (let n = 1; n < ck.length; n++) if (ck[n - 1] >= 2.5 && ck[n] < 2.5) ckDown.push(n * dt);
    const qDown: number[] = [];
    for (let n = 1; n < q.length; n++) if (q[n - 1] >= 2.5 && q[n] < 2.5) qDown.push(n * dt);
    expect(ckDown.length).toBeGreaterThanOrEqual(3);
    for (const t of [...qUp, ...qDown]) expect(ckDown.some((c) => t >= c && t - c < 0.02)).toBe(true);
    // CK の立ち下がりのたびに Q が入れかわる(上がる + 下がる = 立ち下がりの数)
    expect(qUp.length + qDown.length).toBe(ckDown.length);
  });
  it('通らない組み方', () => {
    // 逆の位相(0 → 1 で入れかわる)
    check(
      st,
      {
        only: ['p1 gateNand 4 15 0'],
        onlyW: ['2,15 2,14 4,14', '4,14 4,16', '2,14 2,0 26,0 26,14 15,14 15,13', '7,15 7,14 5,14 5,13', ...loop],
      },
      0.5,
      false,
    );
    // G1・G2 に同じ CK(収束の警告が 1 件)
    const same = check(st, { only: [], onlyW: ['2,15 2,14 15,14 15,13', '5,14 5,13', ...loop] }, 0.5, false);
    expect(same.sim?.warnings.length).toBe(1);
    check(st, { only: [], onlyW: ['2,15 2,0 25,0 25,5'] }, 0.5, false); // CK を Q に直接
    check(st, { dw: ['24,7 24,1', '24,1 3,1'], w: ['25,5 25,1 3,1'] }, 0.5, false); // Q を D1 へ戻す
  });
});
