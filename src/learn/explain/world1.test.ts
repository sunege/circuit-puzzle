// ワールド 1 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';

/** 想定解を変えて計算した、測定点 label の時刻 t の値(電圧は V、電流は mA) */
function at(stageId: number, label: string, change: ExplainChange = {}, t = 0.5): number {
  const line = explainTry(stageId, { ...change, atS: [t] }).series.find((s) => s.label === label);
  if (!line?.at?.[0]) throw new Error(`${label} の値がありません`);
  return line.at[0].value * (line.unit === 'A' ? 1000 : 1);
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
