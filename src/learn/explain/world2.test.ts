// ワールド 2 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
import { describe, expect, it } from 'vitest';
import { explainOf, explainStage } from '../explain';
import { explainTry } from '../explainTry';
import type { ExplainChange } from '../explainTry';
import type { WaveFigure } from '../types';
import { figureSim, simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

/** 見比べの選択肢 label の、1 秒より後の OUT の最大・最小 */
function outRange(stageId: number, label: string): { max: number; min: number } {
  const figure = explainOf(stageId)?.cards.flatMap((c) => c.compare ?? []).find((c) => c.label === label)?.figure as WaveFigure;
  const stage = explainStage(stageId)!;
  const { ev, sim } = figureSim(stage, figure);
  const late = simSeries(stage, ev, sim, 'OUT').values.filter((_, i) => sim.times[i]! > 1);
  return { max: Math.max(...late), min: Math.min(...late) };
}

/** 文の「約 N V」と合うか(四捨五入の幅。0.05 V まで) */
function about(actual: number, written: number): void {
  expect(Math.abs(actual - written), `${actual} V は 約 ${written} V ではない`).toBeLessThan(0.05);
}

/** 想定解を変えて計算した、OUT の時刻 t の値 */
function at(stageId: number, t: number, change: ExplainChange = {}): number {
  const line = explainTry(stageId, { ...change, atS: [t] }).series.find((s) => s.label === 'OUT');
  if (!line?.at?.[0]) throw new Error('OUT の値がありません');
  return line.at[0].value;
}

describe('id 11(ステージ 18)', () => {
  it('中点 41% で 3.7 V', () => about(at(11, 0.5), 3.7));
});

describe('id 12・13(ステージ 19・20)', () => {
  it('id 12: 0.2 秒で約 3.2 V。約 4.6 V まで上がり、約 0.4 V まで下がる', () => {
    about(at(12, 0.2), 3.2);
    about(outRange(12, '10 µF').max, 4.6);
    about(outRange(12, '10 µF').min, 0.4);
  });
  it('id 12: 100 µF では 2 V に届かない', () => {
    expect(outRange(12, '100 µF').max).toBeLessThan(2);
  });
  it('id 13: 0.1 秒で約 1.8 V、切り替わりの前に約 0 V。100 kΩ では約 3 V 残る', () => {
    about(at(13, 0.1), 1.8);
    about(at(13, 0.49), 0);
    expect(Math.round(at(13, 0.49, { set: { p2: 100000 } }))).toBe(3);
  });
  it('id 13: 上下に約 5 V ずつ跳ねる。抵抗を外すと入力と同じ 0〜5 V', () => {
    expect(Math.round(outRange(13, '10 kΩ').max)).toBe(5);
    expect(Math.round(outRange(13, '10 kΩ').min)).toBe(-5);
    about(outRange(13, '抵抗なし').max, 5);
    about(outRange(13, '抵抗なし').min, 0);
  });
});

describe('id 146(ステージ 21)', () => {
  it('はじめは約 3 V、0.5 秒を過ぎると 山 約 1 V・谷 約 −1 V', () => {
    about(at(146, 0.001), 3.03);
    about(at(146, 0.525), 1);
    about(at(146, 0.575), -1);
  });
  it('1 µF で約 ±0.5 V。100 µF では 1 秒たっても中心が 0 V より 1 V ほど上。抵抗なしは入力と同じ 2〜4 V', () => {
    const late = (change: ExplainChange) => explainTry(146, { ...change, fromS: 0.9 }).series.find((s) => s.label === 'OUT')!;
    about(late({ set: { p1: 0.000001 } }).max, 0.53);
    about(late({ set: { p1: 0.000001 } }).min, -0.53);
    expect(late({ set: { p1: 0.0001 } }).mean).toBeGreaterThan(1);
    about(late({ remove: ['p2'] }).max, 4);
    about(late({ remove: ['p2'] }).min, 2);
  });
});

describe('id 124(ステージ 21)', () => {
  it('想定解: 谷 約 −0.7 V・山 約 6.6 V', () => {
    const r = outRange(124, '想定解');
    about(r.min, -0.7);
    about(r.max, 6.6);
  });
  it('ダイオードなし: 山 約 3.9 V・谷 約 −4.1 V(持ち上がらない)', () => {
    const r = outRange(124, 'ダイオードなし');
    about(r.max, 3.9);
    about(r.min, -4.1);
  });
  it('抵抗 10 kΩ: 山 約 3.4 V(電圧を保てない)', () => {
    about(outRange(124, '抵抗 10 kΩ').max, 3.4);
  });
});

describe('id 14(ステージ 22)', () => {
  it('閉じて 0.4 秒後: 40 µF で約 3.2 V、4 µF で 5 V、400 µF で約 0.5 V', () => {
    about(at(14, 0.9), 3.2);
    about(at(14, 0.9, { set: { p1: 0.00001 } }), 5);
    about(at(14, 0.9, { set: { p1: 0.001 } }), 0.5);
  });
});

describe('id 15(ステージ 23)', () => {
  it('3 V に落ち着く。時定数は約 0.07 秒(3 V の 63% = 約 1.9 V)', () => {
    about(at(15, 0.49), 3);
    expect(at(15, 0.067) / 3).toBeCloseTo(0.63, 1);
  });
  it('下の抵抗を外すと約 8.3 V、コンデンサを外しても 3 V', () => {
    about(outRange(15, '下を外す').max, 8.3);
    about(outRange(15, 'コンデンサなし').max, 3);
  });
});

describe('id 125(ステージ 24)', () => {
  it('想定解: ±0.5 V。跳んだ直後も、落ち着いたあとも同じ', () => {
    expect(at(125, 0.51)).toBeCloseTo(0.5, 2);
    expect(at(125, 0.74)).toBeCloseTo(0.5, 2);
  });
  it('コンデンサなし: 約 0.2 V までしか届かない', () => {
    expect(at(125, 0.74, { remove: ['p2'] })).toBeCloseTo(0.16, 2);
  });
  it('抵抗なし: 約 0.6 V から約 0.4 V へ下がる', () => {
    expect(at(125, 1.01, { remove: ['p1'] })).toBeCloseTo(0.59, 2);
    expect(at(125, 1.24, { remove: ['p1'] })).toBeCloseTo(0.38, 2);
  });
});
