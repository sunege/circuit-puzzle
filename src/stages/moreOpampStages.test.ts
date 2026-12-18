// 面 id 128〜130(ステージ 42・44・46)(T342): 想定解と、通らない組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.70-more-stages.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, errorOf, expectReference, range, risingCrossings, variant, wave } from './moreStagesFixture';

describe('面 id 128(ステージ 42)小さな波を折り返す', () => {
  const st = getStage(128);
  it('想定解', () => expectReference(st));
  it('OUT の山が + の半分も − の半分も 0.99〜1.01 V(小さくならない)', () => {
    const out = wave(evaluateBoard(st, variant(st)), '16,8');
    for (const [t0, t1] of [[0.1, 0.15], [0.35, 0.4]]) {
      const { max } = range(st, out, t0, t1);
      expect(max).toBeGreaterThan(0.99);
      expect(max).toBeLessThan(1.01);
    }
  });
  it('通らない組み方', () => {
    // ダイオードの手前から戻す: 折り返す側(−1 倍) / そのままの側
    check(st, { dw: ['11,5 13,5'], w: ['11,5 12,5 12,7 12,8'] }, 5.3877, false);
    check(st, { dw: ['6,2 6,1', '6,1 13,1', '13,1 13,3'], w: ['6,2 6,1 9,1 9,3'] }, 0.3325, false);
    check(st, { only: ['x1 diode 5 8 0'], onlyW: ['2,10 2,8 5,8', '7,8 16,8'] }, 0.645, false); // ダイオード 1 個だけ
    check(st, { only: [], onlyW: ['2,10 2,8 16,8'] }, 0.9976, false); // 入力を直接
  });
  it('抵抗を 1 本替えると誤差 0.26〜0.60', () => {
    for (const [id, value] of [['p5', 22000], ['p5', 4700], ['p6', 22000], ['p6', 4700]] as const) {
      const e = errorOf(st, { set: { [id]: { value } } });
      expect(e).toBeGreaterThan(0.25);
      expect(e).toBeLessThan(0.61);
    }
  });
});

describe('面 id 129(ステージ 44)レベルメーター', () => {
  const st = getStage(129);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    // 1 段目の + と − を逆に
    check(
      st,
      { drop: ['p7'], add: ['x1 opamp 8 11 0'], dw: ['3,10 8,10', '6,12 8,12'], w: ['3,10 5,10 5,13 8,13 8,12', '6,12 7,12 7,10 8,10'] },
      1.0,
      false,
    );
    check(st, { dw: ['3,2 8,2', '3,10 8,10'], w: ['5,6 5,2 8,2', '5,6 5,10 8,10'] }, 0.4982, false); // 3 つとも同じ高さ(4.5 V)
  });
  it('はしごの抵抗を 1 本替えると誤差 0.27〜0.42', () => {
    for (const id of ['p1', 'p2', 'p3', 'p4']) {
      for (const value of [4700, 22000]) {
        const e = errorOf(st, { set: { [id]: { value } } });
        expect(e).toBeGreaterThan(0.26);
        expect(e).toBeLessThan(0.43);
      }
    }
  });
  it('再生すると LED が 1 つずつ増えて 1 つずつ消える(点灯数 2 → 3 → 2 → 1 → 0 → 1。2 s ちょうどで 2)', () => {
    const ev = evaluateBoard(st, variant(st));
    const outs = ['16,11', '16,7', '16,3'].map((at) => wave(ev, at));
    const dt = st.dtS ?? 1e-3;
    const lit = (n: number): number => outs.filter((v) => v[n] > 4.5).length;
    const seq: number[] = [];
    for (let n = Math.round(0.05 / dt); n < outs[0].length; n++) {
      const c = lit(n);
      if (seq[seq.length - 1] !== c) seq.push(c);
    }
    expect(seq).toEqual([2, 3, 2, 1, 0, 1]);
    // 三角波(4.5 V から上がる)の頂上 0.5 s で 3 つ、谷 1.5 s で 0 個
    expect(lit(Math.round(0.5 / dt))).toBe(3);
    expect(lit(Math.round(1.5 / dt))).toBe(0);
  });
});

describe('面 id 130(ステージ 46)きれいな波を生む', () => {
  const st = getStage(130);
  it('想定解', () => expectReference(st));
  it('2〜3 秒の OUT が約 7 Hz・±2.2 V', () => {
    const out = wave(evaluateBoard(st, variant(st)), '14,8');
    const { max, min } = range(st, out, 2, 3);
    expect(max).toBeGreaterThan(2.0);
    expect(max).toBeLessThan(2.4);
    expect(min).toBeLessThan(-2.0);
    expect(min).toBeGreaterThan(-2.4);
    const n = risingCrossings(st, out, 0, 2, 3).length;
    expect(n).toBeGreaterThanOrEqual(6);
    expect(n).toBeLessThanOrEqual(8);
  });
  it('通らない組み方', () => {
    // 直列と並列を入れかえ
    check(
      st,
      {
        only: ['x1 resistor 8 10 90 10000', 'x2 capacitor 8 13 90 0.0000022', 'x3 resistor 11 12 0 10000', 'x4 capacitor 11 10 0 0.0000022'],
        onlyW: ['8,9 8,10', '8,12 8,13', '8,15 8,16', '8,10 11,10', '11,10 11,12', '13,10 13,12', '13,10 13,8'],
      },
      1.0,
      false,
    );
    // OUT → 22 kΩ → P、P → 10 kΩ → GND(波を選ばない)
    check(
      st,
      {
        only: ['x1 resistor 13 9 90 22000', 'x2 resistor 8 11 90 10000'],
        onlyW: ['13,8 13,9', '13,11 13,12 10,12 10,10 8,10', '8,9 8,11', '8,13 8,16'],
      },
      1.0,
      false,
    );
  });
  it('値を 1 つ替えると誤差 0.89 以上', () => {
    for (const [id, value] of [['p1', 1e-6], ['p1', 4.7e-6], ['p2', 4700], ['p2', 22000], ['p3', 1e-6], ['p3', 4.7e-6], ['p4', 4700], ['p4', 22000]] as const) {
      expect(errorOf(st, { set: { [id]: { value } } })).toBeGreaterThanOrEqual(0.89);
    }
  });
});
