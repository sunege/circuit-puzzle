// シンセサイザー 2 の面 99〜101(T233): 想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';

type Stage = ReturnType<typeof getStage>;
type Edit = { loose?: true; short?: true; vals?: Record<string, number>; drop?: string[]; wires?: Wire[]; parts?: PlacedPart[] };

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const build = (st: Stage, o: Edit = {}): BoardState => {
  const { vals = {}, drop = [], wires = [], parts = [] } = o;
  const ps = st.reference.parts.filter((p) => !drop.includes(p.id)).map((p) => (p.id in vals ? { ...p, value: vals[p.id] } : p));
  return withFixedParts(st.fixedParts, { parts: [...ps, ...parts], wires: [...st.reference.wires, ...wires] }, st.fixedWires);
};
/** 誤差(許容 0.03)・合格・ショートなしを確かめる。 */
const check = (st: Stage, o: Edit, e: number, pass: boolean) => {
  // 部品の数の制限をこえる盤(loose)は、制限を外して誤差だけを測る
  const ev = evaluateBoard(o.loose ? { ...st, limits: undefined } : st, build(st, o));
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.error ?? NaN).toBeCloseTo(e, 2);
  expect(ev.judge?.short).toBe(o.short === true);
  expect(ev.judge?.passed).toBe(pass);
};
const solves = (st: Stage) => {
  const ev = evaluateBoard(st, withFixedParts(st.fixedParts, st.reference, st.fixedWires));
  expect(ev.issues).toEqual([]);
  expect(ev.burned).toEqual([]);
  expect(ev.sim?.warnings ?? []).toEqual([]);
  expect(ev.judge?.error).toBe(0);
  expect(ev.judge?.short).toBe(false);
  expect(ev.judge?.passed).toBe(true);
};
const common = (st: Stage) => {
  expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.03 });
  expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([0.6, 2e-5, true, 5]);
  expect(st.switchEvents).toEqual({ switch: [{ t: 0.05, closed: true }, { t: 0.35, closed: false }] });
  expect(st.markers).toHaveLength(1);
  expect(st.fixedParts.find((p) => p.type === 'acSource')?.params).toEqual({ amplitude: 5, hz: 440, wave: 'triangle' });
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
};

describe('面 99 音量の形(AR + VCA)', () => {
  const st = getStage(99); // p1 = スイッチ側の抵抗、p2 = コンデンサ、p3 = GND への抵抗
  it('定義と想定解(誤差 0・ショートなし)', () => {
    common(st);
    expect(st.limits).toEqual({ resistor: 2, capacitor: 1 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'battery', 'switch', 'multiplier']);
    expect(st.debut).toEqual({ 'resistor:1000': 1, 'resistor:10000': 1, 'capacitor:0.00001': 1 });
    solves(st);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p3: 6800 } }, 0.04], [{ vals: { p3: 15000 } }, 0.045], [{ vals: { p1: 2200 } }, 0.049], [{ vals: { p2: 4.7e-6 } }, 0.065], [{ vals: { p2: 2.2e-5 } }, 0.082],
      [{ drop: ['p3'] }, 0.251], [{ drop: ['p2'] }, 0.148], [{ vals: { p1: 10000, p3: 1000 } }, 0.34], [{ vals: { p3: 1000 } }, 0.201],
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('合格', () => {
    check(st, { vals: { p1: 2200, p2: 4.7e-6, p3: 22000 } }, 0.003, true);
    check(st, { vals: { p3: 8200 } }, 0.021, true);
    check(st, { vals: { p3: 12000 } }, 0.02, true);
  });
});

describe('面 100 ポーンと鳴らす(AD + VCA)', () => {
  const st = getStage(100); // p1 = コンデンサ、p2 = GND への抵抗、p3 = 乗算器。スイッチの先 (4,6)、ENV (7,6)・(7,8)
  const cap = (id: string, x: number): PlacedPart => ({ id, type: 'capacitor', x, y: 8, rot: 90, value: 1e-5 });
  it('定義と想定解', () => {
    common(st);
    expect(st.limits).toEqual({ multiplier: 1, resistor: 1, capacitor: 1 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'battery', 'switch']);
    expect(st.debut).toEqual({ multiplier: 1, 'resistor:10000': 1, 'capacitor:0.00001': 1 });
    solves(st);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p2: 6800 } }, 0.036], [{ vals: { p2: 15000 } }, 0.043], [{ vals: { p1: 4.7e-6 } }, 0.064], [{ vals: { p1: 2.2e-5 } }, 0.085], [{ vals: { p2: 1000 } }, 0.125],
      // 99 の想定解を写す(1 kΩ → ENV、ENV と GND の間に 10 µF と 10 kΩ)
      [{ loose: true, drop: ['p1'], parts: [{ id: 'q1', type: 'resistor', x: 5, y: 6, rot: 0, value: 1000 }, cap('q2', 6)], wires: [w('q3', [6, 8], [7, 8])] }, 0.27],
      // スイッチの先を Y に直接(GND へ 10 kΩ)
      [{ drop: ['p1'], wires: [w('q1', [5, 6], [7, 6])] }, 0.263],
      // ENV と GND の間に 10 µF を足す(スイッチの先の 10 µF と直列になり、押した瞬間の電流が 1 A を超えてショート判定になる。どちらにしても不合格)
      [{ loose: true, short: true, parts: [cap('q1', 6)], wires: [w('q2', [6, 8], [7, 8])] }, 0.06],
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('合格', () => {
    check(st, { vals: { p1: 4.7e-6, p2: 22000 } }, 0.003, true);
    check(st, { vals: { p2: 8200 } }, 0.019, true);
    check(st, { vals: { p2: 12000 } }, 0.019, true);
  });
});

describe('面 101 音の形を決める(ADSR)', () => {
  const st = getStage(101); // p1 = 足す抵抗、p2 = 足すコンデンサ(100 Ω の先 (4,4) から (5,4)→(5,6) の分かれ道)
  it('定義と想定解(固定の 100 Ω があるのでショートなし)', () => {
    common(st);
    expect(st.limits).toEqual({ resistor: 1, capacitor: 1 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'battery', 'switch', 'multiplier', 'capacitor', 'resistor', 'resistor']);
    expect(st.fixedParts.find((p) => p.id === 'f7')?.value).toBe(100);
    expect(st.debut).toEqual({ 'resistor:10000': 1, 'capacitor:0.000022': 1 });
    solves(st);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p1: 4700 } }, 0.047], [{ vals: { p1: 22000 } }, 0.035], [{ vals: { p2: 1e-5 } }, 0.04], [{ vals: { p2: 4.7e-5 } }, 0.05],
      [{ drop: ['p2'] }, 0.1], [{ drop: ['p1'] }, 0.074], [{ vals: { p1: 1000, p2: 1e-5 } }, 0.132],
      [{ drop: ['p2'], vals: { p1: 1000 } }, 0.136], // 99 の 1 kΩ だけ(コンデンサなし)
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('合格', () => {
    for (const [o, e] of [[{ vals: { p1: 6800 } }, 0.023], [{ vals: { p1: 15000 } }, 0.02], [{ vals: { p2: 1.5e-5 } }, 0.021], [{ vals: { p2: 3.3e-5 } }, 0.026]] as [Edit, number][]) check(st, o, e, true);
  });
});
