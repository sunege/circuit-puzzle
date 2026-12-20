// ワールド 6 の解説に書いた数値(面の値を変えたとき、解説が古くなったことに気づけるように)。
// 「ほかの故障なら」「ほかの選択肢なら」は、故障の場所・箱の中身だけを替えた面で計算する。
import { describe, expect, it } from 'vitest';
import type { PlacedPart, Wire } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { explainStage } from '../explain';
import type { CircuitFigure } from '../types';
import { withPoints } from '../validateExplain';
import { figureSim, simSeries } from '../wave';
import { loadAllExplains } from '../explain';

await loadAllExplains();

type Line = { times: ArrayLike<number>; values: ArrayLike<number> };

function solve(stage: StageDef, label: string, show: CircuitFigure['show'], set?: Record<string, number>): Line {
  const { ev, sim } = figureSim(stage, { kind: 'wave', stage: stage.id, show, ...(set ? { set } : {}) });
  return { times: sim.times, values: simSeries(stage, ev, sim, label).values };
}

function at(line: Line, t: number): number {
  let k = 0;
  for (let i = 0; i < line.times.length; i++) if (Math.abs(line.times[i]! - t) < Math.abs(line.times[k]! - t)) k = i;
  return line.values[k]!;
}

/** 時刻 from から後の揺れの幅 */
function swing(line: Line, from: number): number {
  const v = Array.from(line.values).filter((_, i) => line.times[i]! >= from);
  return Math.max(...v) - Math.min(...v);
}

/** 抵抗・コンデンサの故障の面に、測る点を足したもの */
function faultStage(id: number, fault?: Pick<NonNullable<StageDef['fault']>, 'partId' | 'mode' | 'value'>): StageDef {
  const s = explainStage(id)!;
  const stage = id === 43 ? s : withPoints(s, [{ label: '間', x: 6, y: 2 }]);
  return fault ? { ...stage, fault: { ...fault, maxRepairs: 2 } } : stage;
}

describe('故障の面', () => {
  it('id 40(ステージ 49): 直す前は間 9 V・OUT 0 V、直すと約 4.6 V。R1 が切れていたら間も 0 V', () => {
    expect(at(solve(faultStage(40), '間', 'fixed'), 1)).toBeCloseTo(9, 2);
    expect(at(solve(faultStage(40), 'OUT', 'fixed'), 1)).toBeCloseTo(0, 2);
    expect(at(solve(faultStage(40), 'OUT', 'reference'), 1)).toBeCloseTo(4.64, 2);
    expect(at(solve(faultStage(40, { partId: 'r1', mode: 'open' }), '間', 'fixed'), 1)).toBeCloseTo(0, 2);
  });
  it('id 41(ステージ 51): R1・R2 のどちらがショートしても OUT は 4.5 V。間は 9 V と 4.5 V', () => {
    expect(at(solve(faultStage(41), 'OUT', 'fixed'), 1)).toBeCloseTo(4.5, 2);
    expect(at(solve(faultStage(41), '間', 'fixed'), 1)).toBeCloseTo(4.5, 2);
    const r1 = faultStage(41, { partId: 'r1', mode: 'short' });
    expect(at(solve(r1, 'OUT', 'fixed'), 1)).toBeCloseTo(4.5, 2);
    expect(at(solve(r1, '間', 'fixed'), 1)).toBeCloseTo(9, 2);
    expect(at(solve(faultStage(41), 'OUT', 'reference'), 1)).toBeCloseTo(3, 2);
  });
  it('id 42(ステージ 53): 0.1 秒後に約 5.7 V(R1 が 1 kΩ でも同じ)、直すと約 0.9 V。直後の電流は約 0.9 mA', () => {
    const broken = solve(faultStage(42), 'OUT', 'fixed');
    const r1 = solve(faultStage(42, { partId: 'r1', mode: 'value', value: 1000 }), 'OUT', 'fixed');
    for (const t of [0.505, 0.55, 0.6, 1]) expect(at(r1, t)).toBeCloseTo(at(broken, t), 2);
    expect(at(broken, 0.6)).toBeCloseTo(5.7, 1);
    expect(at(solve(faultStage(42), 'OUT', 'reference'), 0.6)).toBeCloseTo(0.86, 1);
    expect(at(solve(faultStage(42), 'OUT', 'reference'), 1.5)).toBeCloseTo(5.69, 1);
    expect((at(solve(faultStage(42), '間', 'fixed'), 0.501) - at(broken, 0.501)) / 10).toBeCloseTo(0.88, 2);
  });
  it('id 43(ステージ 55): 揺れの幅(手前・OUT)は、C2 切れ・正常・C1 切れ・R1 ショートの順に表のとおり', () => {
    const pair = (s: StageDef, show: CircuitFigure['show']): number[] => ['R1 の手前', 'OUT'].map((l) => swing(solve(s, l, show), 1));
    const near = (got: number[], want: number[]): void => got.forEach((v, i) => expect(Math.abs(v / want[i]! - 1)).toBeLessThan(0.05));
    near(pair(faultStage(43), 'fixed'), [0.38, 0.34]);
    near(pair(faultStage(43), 'reference'), [0.38, 0.067]);
    near(pair(faultStage(43, { partId: 'c1', mode: 'open' }), 'fixed'), [2.0, 0.32]);
    near(pair(faultStage(43, { partId: 'r1', mode: 'short' }), 'fixed'), [0.21, 0.21]);
  });
});

/** 箱の中身を替えて想定解の実験をしたときの OUT */
function boxOut(id: number, parts?: PlacedPart[], p1 = id === 44 ? 10000 : 1000, extra: Wire[] = []): Line {
  const s = explainStage(id)!;
  const box = s.blackBox!;
  return solve(parts ? { ...s, blackBox: { ...box, parts, wires: [...(box.wires ?? []), ...extra] } } : s, 'OUT', 'reference', { p1 });
}
const resistor = (value: number): PlacedPart => ({ id: 'r1', type: 'resistor', x: 9, y: 5, rot: 90, value });
const capacitor = (value: number): PlacedPart => ({ id: 'c1', type: 'capacitor', x: 9, y: 5, rot: 90, value });
const series = (r: number, c: number): PlacedPart[] => [{ ...resistor(r), rot: 0 }, { ...capacitor(c), x: 11 }];

describe('箱の面', () => {
  it('id 44(ステージ 50): 選択肢ごとの OUT', () => {
    expect(at(boxOut(44), 0.5)).toBeCloseTo(2.88, 2);
    const values = [1000, 2200, 4700, 10000, 22000];
    const by = (p1: number): number[] => values.map((r) => at(boxOut(44, [resistor(r)], p1), 0.5));
    [0.82, 1.62, 2.88, 4.5, 6.19].forEach((v, i) => expect(by(10000)[i]).toBeCloseTo(v, 2));
    [4.5, 6.19, 7.42, 8.18, 8.61].forEach((v, i) => expect(by(1000)[i]).toBeCloseTo(v, 2));
  });
  it('id 45(ステージ 52): 0.1 秒後と 0.5 秒後。10 kΩ をつなぐと 0.5 秒で約 2 V', () => {
    const ends = (l: Line): number[] => [at(l, 0.1), at(l, 0.499)];
    const near = (got: number[], want: number[]): void => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 1));
    near(ends(boxOut(45)), [3.17, 4.97]);
    near(ends(boxOut(45, [capacitor(1e-5)])), [5, 5]);
    near(ends(boxOut(45, [capacitor(1e-3)])), [0.48, 1.97]);
    near(ends(boxOut(45, [resistor(1000)])), [2.5, 2.5]);
    expect(at(boxOut(45, undefined, 10000), 0.499)).toBeCloseTo(1.97, 1);
  });
  it('id 46(ステージ 54): 測り始めと 0.5 秒後。逆につなぐのは、箱のダイオードを逆にしたのと同じ', () => {
    const ends = (l: Line): number[] => [at(l, 0), at(l, 0.5)];
    ends(boxOut(46)).forEach((v) => expect(v).toBeCloseTo(9, 2));
    const turned: PlacedPart[] = [{ id: 'd1', type: 'diode', x: 9, y: 5, rot: 90 }];
    ends(boxOut(46, turned)).forEach((v) => expect(v).toBeCloseTo(0.78, 2));
    ends(boxOut(46, [resistor(1000)])).forEach((v) => expect(v).toBeCloseTo(4.5, 2));
    const [first, last] = ends(boxOut(46, [capacitor(1e-4)]));
    expect(first).toBeLessThan(0.1);
    expect(last).toBeCloseTo(8.94, 1);
    expect(at(boxOut(46, turned, 10000), 0.5)).toBeCloseTo(0.71, 2);
    expect(at(boxOut(46, [resistor(1000)], 10000), 0.5)).toBeCloseTo(0.82, 2);
  });
  it('id 47(ステージ 56): 始まりと 0.5 秒後', () => {
    const ends = (l: Line): number[] => [at(l, 0), at(l, 0.499)];
    const near = (got: number[], want: number[]): void => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 1));
    near(ends(boxOut(47)), [2.51, 4.79]);
    near(ends(boxOut(47, series(10000, 1e-5))), [4.55, 4.995]);
    near(ends(boxOut(47, [resistor(1000)])), [2.5, 2.5]);
    const link: Wire[] = [{ id: 'w3', from: { x: 9, y: 5 }, to: { x: 11, y: 5 } }, { id: 'w4', from: { x: 9, y: 7 }, to: { x: 11, y: 7 } }];
    near(ends(boxOut(47, [resistor(1000), { ...capacitor(1e-4), x: 11 }], 1000, link)), [0.05, 2.5]);
  });
});
