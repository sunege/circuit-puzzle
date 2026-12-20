// ワールド 1 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 想定解を変えて計算した、測定点 label の時刻 t の値(電圧は V、電流は mA) */
function at(stageId: number, label: string, change: ExplainChange = {}, t = 0.5): number {
  const line = explainTry(stageId, { ...change, atS: [t] }).series.find((s) => s.label === label);
  if (!line?.at?.[0]) throw new Error(`${label} の値がありません`);
  return line.at[0].value * (line.unit === 'A' ? 1000 : 1);
}

/** 測定点 OUT の範囲 fromS〜(toS)の最大・最小 */
function range(stageId: number, change: ExplainChange): { max: number; min: number; ripple: number } {
  const s = explainTry(stageId, change).series.find((x) => x.label === 'OUT');
  if (!s) throw new Error('OUT の値がありません');
  return { max: s.max, min: s.min, ripple: s.max - s.min };
}

/** 文の数値と合うか(四捨五入の幅。0.05 まで) */
function about(actual: number, written: number): void {
  expect(Math.abs(actual - written), `${actual} は 約 ${written} ではない`).toBeLessThan(0.05);
}

describe('電圧を作る・分ける', () => {
  it('id 1(ステージ 1): 1.5 V', () => about(at(1, 'OUT'), 1.5));
  it('id 31(ステージ 2): 4.5 V。下を外すと 9 V、下を 4.7 kΩ で約 2.9 V', () => {
    about(at(31, 'OUT'), 4.5);
    about(at(31, 'OUT', { remove: ['p1'] }), 9);
    about(at(31, 'OUT', { set: { p1: 4700 } }), 2.9);
  });
  it('id 2(ステージ 3): 3 V。上下を逆にすると 6 V、上を 47 kΩ で約 1.6 V', () => {
    about(at(2, 'OUT'), 3);
    about(at(2, 'OUT', { set: { p2: 10000, p3: 20000 } }), 6);
    about(at(2, 'OUT', { set: { p2: 47000 } }), 1.6);
  });
  it('id 4(ステージ 6): 1 本変えると OUT1 も OUT2 も変わる', () => {
    const both = (change?: ExplainChange): number[] => [at(4, 'OUT1', change), at(4, 'OUT2', change)];
    both().forEach((v, i) => about(v, [6, 4.5][i]!));
    both({ set: { p2: 1000 } }).forEach((v, i) => about(v, [7.2, 5.4][i]!));
    both({ set: { p3: 2000 } }).forEach((v, i) => about(v, [6.4, 3.9][i]!));
  });
});

describe('電流を決める', () => {
  it('id 32(ステージ 4): 9 mA', () => about(at(32, '電流'), 9));
  it('id 3(ステージ 5): 2 本で 10 mA、1 本で 5 mA、470 Ω 1 本で約 19 mA', () => {
    about(at(3, '電流'), 10);
    about(at(3, '電流', { remove: ['p2'] }), 5);
    expect(Math.round(at(3, '電流', { remove: ['p2'], set: { p3: 470 } }))).toBe(19);
  });
});

describe('スイッチで切り替える', () => {
  it('id 5(ステージ 7): 0 V から 3 V。下の抵抗を外すと、閉じる前から約 9 V', () => {
    about(at(5, 'OUT', {}, 0.5), 0);
    about(at(5, 'OUT', {}, 2), 3);
    about(at(5, 'OUT', { remove: ['p4'] }, 0.5), 9);
  });
  it('id 38(ステージ 8): 1 秒で 3 V、2 秒で 4.5 V', () => {
    about(at(38, 'OUT', {}, 1.5), 3);
    about(at(38, 'OUT', {}, 2.5), 4.5);
  });
  it('id 122(ステージ 9): 切り替わるたびに 0 V と 9 V。抵抗を外すと、切れている間も約 9 V', () => {
    [0, 9, 0, 9].forEach((v, i) => about(at(122, 'OUT', {}, i + 0.5), v));
    about(at(122, 'OUT', { remove: ['p1'] }, 0.5), 9);
    about(at(122, 'OUT', { remove: ['p1'] }, 2.5), 9);
  });
  it('id 122(ステージ 9): 1〜2 秒は線 B(w4)、3〜4 秒は線 A(w3)を通る', () => {
    about(at(122, 'OUT', { removeWires: ['w3'] }, 1.5), 9);
    about(at(122, 'OUT', { removeWires: ['w4'] }, 1.5), 0);
    about(at(122, 'OUT', { removeWires: ['w4'] }, 3.5), 9);
    about(at(122, 'OUT', { removeWires: ['w3'] }, 3.5), 0);
  });
});

describe('コンデンサにためる・逃がす', () => {
  it('id 6(ステージ 10): 閉じて 1 秒後に約 3.2 V、2.5 秒後に約 4.6 V', () => {
    about(at(6, 'OUT', {}, 1.5), 3.2);
    about(at(6, 'OUT', {}, 3), 4.6);
  });
  it('id 6(ステージ 10): 10 µF は 0.5 秒後に約 5 V、1000 µF は 2.5 秒後でも約 1.1 V', () => {
    about(at(6, 'OUT', { set: { p4: 0.00001 } }, 1), 5);
    about(at(6, 'OUT', { set: { p4: 0.001 } }, 3), 1.1);
  });
  it('id 7(ステージ 11): 2 秒で約 4.3 V、3 秒で約 1.6 V、5 秒で約 0.2 V。逃げ道がなければ約 4.3 V のまま', () => {
    [4.3, 1.6, 0.2].forEach((v, i) => about(at(7, 'OUT', {}, [2, 3, 5][i]!), v));
    about(at(7, 'OUT', { removeWires: ['w4', 'w5'] }, 5), 4.3);
  });
  it('id 39(ステージ 12): 切り替わる時刻の値', () => {
    [3.2, 1.2, 3.6, 1.3].forEach((v, i) => about(at(39, 'OUT', {}, i + 1), v));
  });
});

describe('交流を直流にする', () => {
  it('id 8(ステージ 13): 正の山は約 4.3 V、負の山は 0 V', () => {
    about(at(8, 'OUT', {}, 0.025), 4.3);
    about(at(8, 'OUT', {}, 0.075), 0);
  });
  it('id 9(ステージ 14): 揺れは 1000 µF で約 0.3 V、100 µF で約 2.3 V、なしでは 0 V まで下がる', () => {
    about(range(9, { fromS: 0.5 }).ripple, 0.3);
    about(range(9, { fromS: 0.5, set: { p2: 0.0001 } }).ripple, 2.3);
    about(range(9, { fromS: 0.5, set: { p2: 0.0001 } }).min, 1.9);
    about(range(9, { fromS: 0.5, remove: ['p2'] }).min, 0);
  });
  it('id 33(ステージ 15): どちらの山も約 5 V。正の山は p3・p4、負の山は p1・p2 を通る', () => {
    about(at(33, 'OUT', {}, 0.025), 5);
    about(at(33, 'OUT', {}, 0.075), 5);
    for (const id of ['p3', 'p4']) about(at(33, 'OUT', { remove: [id] }, 0.025), 0);
    for (const id of ['p1', 'p2']) about(at(33, 'OUT', { remove: [id] }, 0.075), 0);
  });
  it('id 123(ステージ 16): 直列のコンデンサは負の山で約 5.8 V、正の山で約 4.8 V。OUT の山は約 10.5 V', () => {
    const points = [{ label: '入力', x: 2, y: 8 }, { label: '中間', x: 5, y: 8 }];
    const held = (t: number): number => at(123, '中間', { points }, t) - at(123, '入力', { points }, t);
    about(held(1.375), 5.8);
    about(held(1.425), 4.8);
    about(range(123, { fromS: 1.3 }).max, 10.5);
  });
  it('id 123(ステージ 16): 直列 10 µF は 1.5 秒で約 5 V、OUT 側 10 µF は約 5.2〜10.8 V', () => {
    expect(Math.round(at(123, 'OUT', { set: { p1: 0.00001 } }, 1.5))).toBe(5);
    const out = range(123, { fromS: 1.3, set: { p4: 0.00001 } });
    about(out.max, 10.8);
    about(out.min, 5.2);
  });
  it('id 10(ステージ 17): リップルは約 0.14 V、1000 µF だけで約 0.17 V、右上を外すと約 0.34 V', () => {
    const ripple = (remove: string[]): number => range(10, { fromS: 0.5, remove }).ripple;
    expect(ripple([])).toBeCloseTo(0.14, 2);
    expect(ripple(['p6'])).toBeCloseTo(0.17, 2);
    expect(ripple(['p4'])).toBeCloseTo(0.34, 2);
    about(at(10, 'OUT', {}, 0.975), 4.6);
  });
});
