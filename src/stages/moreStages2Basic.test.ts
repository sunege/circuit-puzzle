// 面 id 134〜139(ステージ 30・40・45・48・69・86)(T366): 想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.72-more-stages-2.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, errorOf, expectReference, range, variant, wave } from './moreStagesFixture';

describe('面 id 134(ステージ 30)50 Hz だけ消す', () => {
  const st = getStage(134);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p2'] }, 0.1685, false); // コイルなし
    check(st, { drop: ['p3'] }, 0.1685, false); // コンデンサなし
    check(st, { set: { p3: { value: 4.7e-6 } } }, 0.1558, false);
    check(st, { set: { p3: { value: 2.2e-5 } } }, 0.1442, false);
    check(st, { set: { p1: { value: 1000 } } }, 0.1283, false);
  });
});

describe('面 id 135(ステージ 40)押した方を覚える', () => {
  const st = getStage(135);
  it('想定解', () => expectReference(st));
  it('部品の並びを逆にしても結果が同じ(電源を入れた直後が並びで変わらない)', () => {
    const board = variant(st);
    const rev = { ...board, parts: [...board.parts].reverse() };
    const a = evaluateBoard(st, board);
    const b = evaluateBoard(st, rev);
    expect(b.judge?.passed).toBe(true);
    expect(b.judge?.error).toBeCloseTo(0, 3);
    const wa = wave(a, '13,7');
    const wb = wave(b, '13,7');
    expect(wb.length).toBe(wa.length);
    for (let n = 0; n < wa.length; n += 50) expect(wb[n]).toBeCloseTo(wa[n], 3);
    expect(wb[0]).toBeCloseTo(wa[0], 3);
  });
  it('通らない組み方と、筋の通った別解', () => {
    check(st, { drop: ['p1'] }, 0.5481, false); // 左の NPN なし
    check(st, { drop: ['p2'] }, 0.8055, false); // 右の NPN なし
    check(st, { drop: ['p3'] }, 0.8055, false); // 左 → 右の抵抗なし
    check(st, { set: { p3: { value: 100000 } } }, 0.7585, false);
    check(st, { drop: ['p4'] }, 0.5481, false); // 右 → 左の抵抗なし
    check(st, { set: { p4: { value: 100000 } } }, 0.548, false);
    // 左 → 右を配線で直結: 左のコレクタの 1 kΩ が代わりになるので合格する
    check(st, { drop: ['p3'], dw: ['7,6 9,6'], w: ['5,6 9,6'] }, 0.0, true);
  });
});

describe('面 id 136(ステージ 45)一番高い所を覚える', () => {
  const st = getStage(136);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p3'] }, 0.6756, false); // コンデンサなし
    check(st, { set: { p3: { value: 1e-6 } } }, 0.1796, false);
    check(st, { dw: ['9,2 9,5'], w: ['9,2 7,2 7,5'] }, 0.1895, false); // 手前(ダイオードの前)から戻す
  });
});

describe('面 id 137(ステージ 48)ちょうどよい範囲で光る', () => {
  const st = getStage(137);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    const upper = errorOf(st, { drop: ['p4'] });
    const lower = errorOf(st, { drop: ['p5'] });
    expect(upper).toBeCloseTo(0.5745, 1);
    expect(lower).toBeCloseTo(0.5831, 1);
    for (const id of ['p1', 'p2', 'p3']) {
      for (const value of [4700, 22000]) {
        const e = errorOf(st, { set: { [id]: { value } } });
        expect(e).toBeGreaterThan(0.3);
        expect(e).toBeLessThan(0.6);
      }
    }
  });
});

describe('面 id 138(ステージ 69)電流を写す', () => {
  const st = getStage(138);
  it('想定解', () => expectReference(st));
  it('電流が 0.5 秒の前後で同じ(約 0.99 mA、差 1% 以内)', () => {
    const ev = evaluateBoard(st, variant(st));
    const cur = ev.sim?.currents['a1'];
    if (!cur) throw new Error('a1 の電流がありません');
    const dt = st.dtS ?? 1e-3;
    const before = Math.abs(cur[Math.round(0.25 / dt)]);
    const after = Math.abs(cur[Math.round(0.75 / dt)]);
    expect(before).toBeCloseTo(0.99e-3, 4);
    expect(Math.abs(after - before) / before).toBeLessThan(0.01);
  });
  it('通らない組み方', () => {
    check(st, { drop: ['p1'] }, 5.5705, false); // 左の NPN なし
    check(st, { dw: ['5,6 3,6'] }, 5.5705, false); // 左のコレクタとベースを直結しない
    check(st, { set: { p3: { value: 3900 } } }, 0.8729, false);
    check(st, { set: { p3: { value: 18000 } } }, 0.5444, false);
  });
});

describe('面 id 139(ステージ 86)0 と 1 から階段を作る', () => {
  const st = getStage(139);
  it('想定解', () => expectReference(st));
  it('8 段の高さが 0〜約 4.37 V で等間隔(約 0.62 V)', () => {
    const ev = evaluateBoard(st, variant(st));
    const out = wave(ev, '15,4');
    // 1 秒を 8 等分した各段の真ん中
    const levels: number[] = [];
    for (let k = 0; k < 8; k++) {
      const t = (k + 0.5) / 8;
      const { max, min } = range(st, out, t - 0.01, t + 0.01);
      expect(max - min).toBeLessThan(0.02);
      levels.push((max + min) / 2);
    }
    expect(levels[0]).toBeCloseTo(0, 1);
    expect(levels[7]).toBeCloseTo(4.37, 1);
    for (let k = 1; k < 8; k++) expect(levels[k] - levels[k - 1]).toBeCloseTo(0.625, 1);
  });
  it('通らない組み方', () => {
    check(st, { set: { p3: { value: 20000 }, p5: { value: 20000 } } }, 0.0772, false); // 全部 20 kΩ(横の 10 kΩ も)
    check(st, { set: { p1: { value: 10000 }, p2: { value: 10000 }, p4: { value: 10000 }, p6: { value: 10000 } } }, 0.0772, false); // 全部 10 kΩ
    check(st, { drop: ['p1'] }, 0.0837, false); // 端の 20 kΩ なし
    check(st, { set: { p1: { value: 10000 } } }, 0.0409, false); // 端を 10 kΩ
    check(st, { set: { p3: { value: 20000 } } }, 0.0343, false); // 横の 1 本目を 20 kΩ
  });
});
