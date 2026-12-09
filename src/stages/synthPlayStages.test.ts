// シンセサイザー 2 の面 102〜104(T234): 想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { measureOscillation } from '../judge/judge';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';

type Stage = ReturnType<typeof getStage>;
type Edit = { vals?: Record<string, number>; drop?: string[]; dropWires?: string[]; wires?: Wire[]; parts?: PlacedPart[]; short?: true };

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const build = (st: Stage, o: Edit = {}): BoardState => {
  const { vals = {}, drop = [], dropWires = [], wires = [], parts = [] } = o;
  const ps = st.reference.parts.filter((p) => !drop.includes(p.id)).map((p) => (p.id in vals ? { ...p, value: vals[p.id] } : p));
  const ws = st.reference.wires.filter((x) => !dropWires.includes(x.id));
  return withFixedParts(st.fixedParts, { parts: [...ps, ...parts], wires: [...ws, ...wires] }, st.fixedWires);
};
/** 誤差(許容 0.05 か 0.03)・合格・ショートの有無を確かめる。部品の数の制限は外して測る(写しの盤が制限をこえるため)。 */
const check = (st: Stage, o: Edit, e: number, pass: boolean) => {
  const ev = evaluateBoard({ ...st, limits: undefined }, build(st, o));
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
  return ev;
};
/** 想定解の OUT の、0.05 s 以降の最大の山と、130 Hz 前後の高さ。 */
const outSeries = (st: Stage) => {
  const ev = evaluateBoard(st, withFixedParts(st.fixedParts, st.reference, st.fixedWires));
  if (!ev.sim) throw new Error('sim');
  const t = ev.sim.times as Float64Array;
  const v = readProbe(ev.sim, ev.probes[0]);
  let peak = 0;
  for (let i = 0; i < t.length; i++) if (t[i] >= 0.05) peak = Math.max(peak, Math.abs(v[i]));
  return { t, v, peak };
};
const common = (st: Stage, secs: number, scale: number, tol = 0.05) => {
  expect(st.judge).toEqual({ type: 'envelope', tolerance: tol });
  expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([secs, 2e-5, true, scale]);
  expect(st.markers).toHaveLength(1);
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
};

describe('面 102 ゆらす(トレモロ)', () => {
  const st = getStage(102); // p1 = 電池側の抵抗(7,6)、p2 = LFO 側の抵抗(4,6)、p3 = 乗算器。混ぜた点 (7,5)
  const res = (id: string, x: number, v: number): PlacedPart => ({ id, type: 'resistor', x, y: 8, rot: 90, value: v });
  it('定義と想定解(誤差 0・ショートなし)。OUT の山は soundScaleV 5 に収まる', () => {
    common(st, 0.6, 5);
    expect(st.switchEvents).toBeUndefined();
    expect(st.limits).toEqual({ multiplier: 1, resistor: 2 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'acSource', 'battery']);
    expect(st.fixedParts.map((p) => p.params)).toEqual([{ amplitude: 5, hz: 440, wave: 'triangle' }, { amplitude: 5, hz: 5 }, undefined]);
    expect(st.debut).toEqual({ 'resistor:10000': 1, 'resistor:20000': 1 });
    solves(st);
    const { peak } = outSeries(st);
    expect(peak).toBeCloseTo(3.82, 1);
    expect(peak).toBeLessThan(5);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p2: 33000 } }, 0.063], [{ vals: { p2: 10000 } }, 0.104], [{ vals: { p1: 1000, p2: 1000 } }, 0.104], [{ vals: { p1: 20000, p2: 10000 } }, 0.202],
      // LFO を Y に直接 / 電池を Y に直接
      [{ drop: ['p1', 'p2'], dropWires: ['w3', 'w4', 'w5'], wires: [w('q1', [4, 8], [4, 5]), w('q2', [4, 5], [7, 5])] }, 0.22],
      [{ drop: ['p1', 'p2'], dropWires: ['w3', 'w4'], wires: [w('q1', [7, 8], [7, 6])] }, 0.209],
      // 電池 → 10 kΩ → Y → 20 kΩ → GND(LFO なし)
      [{ drop: ['p2'], dropWires: ['w3', 'w4'], parts: [res('q1', 5, 20000)], wires: [w('q2', [5, 8], [5, 5]), w('q3', [5, 5], [7, 5])] }, 0.076],
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('合格', () => {
    check(st, { vals: { p1: 1000, p2: 2000 } }, 0, true);
    check(st, { vals: { p2: 18000 } }, 0.015, true);
    check(st, { vals: { p2: 22000 } }, 0.013, true);
    check(st, { vals: { p1: 4700, p2: 10000 } }, 0.009, true);
  });
});

describe('面 103 ドラムをたたく', () => {
  const st = getStage(103); // p1 = コイル、p2 = コンデンサ、p3 = 抵抗(OUT (12,4) と GND の間に並べる)
  it('定義と想定解(誤差 0・ショートなし)。約 131 Hz で鳴り、山は soundScaleV 3 に収まる', () => {
    common(st, 0.3, 3, 0.03);
    expect(st.switchEvents).toEqual({ switch: [{ t: 0.05, closed: true }] });
    expect(st.limits).toEqual({ inductor: 1, capacitor: 1, resistor: 1 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['battery', 'switch', 'capacitor']);
    expect(st.fixedParts[2].value).toBe(1e-6);
    expect(st.debut).toEqual({ 'inductor:0.47': 1, 'capacitor:0.0000022': 1, 'resistor:6800': 1 });
    solves(st);
    const { t, v, peak } = outSeries(st);
    expect(peak).toBeCloseTo(2.8, 1);
    expect(peak).toBeLessThan(3);
    expect(measureOscillation(t, v, 0.06).hz ?? 0).toBeCloseTo(131.3, 0);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p3: 3300 } }, 0.033], [{ vals: { p3: 15000 } }, 0.04], [{ drop: ['p3'] }, 0.129], [{ vals: { p1: 0.33 } }, 0.098], [{ vals: { p1: 0.68 } }, 0.107],
      [{ vals: { p2: 1.5e-6 } }, 0.1], [{ vals: { p2: 3.3e-6 } }, 0.095], [{ vals: { p1: 0.33, p2: 3.3e-6 } }, 0.046], [{ vals: { p1: 1, p2: 1e-6 } }, 0.113],
      [{ drop: ['p1'] }, 0.133], [{ vals: { p1: 0.1, p2: 1e-5, p3: 1000 } }, 0.083],
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('合格', () => {
    check(st, { vals: { p3: 4700 } }, 0.018, true);
    check(st, { vals: { p3: 10000 } }, 0.02, true);
    // 抵抗を並べず、コイルと直列に 22 Ω(OUT → 22 Ω → コイル → GND。コンデンサは OUT のまま)
    const series: Edit = {
      drop: ['p3'], dropWires: ['w1', 'w2', 'w3'],
      parts: [{ id: 'q1', type: 'resistor', x: 12, y: 6, rot: 90, value: 22 }],
      wires: [w('q2', [12, 4], [12, 6]), w('q4', [10, 8], [10, 4])],
    };
    check(st, series, 0.005, true);
  });
});

describe('面 104 ボス: 鐘を鳴らす', () => {
  const st = getStage(104); // p1 = 乗算器(A × B)、p2 = 乗算器(× ENV)、p3 = コンデンサ、p4 = 抵抗。RING (7,3)・ENV (10,6)
  it('定義と想定解(誤差 0・ショートなし)。OUT の山は soundScaleV 8 に収まる', () => {
    common(st, 0.6, 8);
    expect(st.switchEvents).toEqual({ switch: [{ t: 0.05, closed: true }] });
    expect(st.limits).toBeUndefined();
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'acSource', 'battery', 'switch']);
    expect(st.fixedParts.slice(0, 2).map((p) => p.params)).toEqual([{ amplitude: 9, hz: 440 }, { amplitude: 9, hz: 620 }]);
    expect(st.debut).toEqual({ 'resistor:22000': 1 });
    solves(st);
    const { peak } = outSeries(st);
    expect(peak).toBeCloseTo(7.18, 1); // 管理者の試作の 6.82 V は別の測り方(0.05 s 以降の |v| の最大はこの値)
    expect(peak).toBeLessThan(8);
  });
  it('通らない', () => {
    const cases: [Edit, number][] = [
      [{ vals: { p4: 10000 } }, 0.085], [{ vals: { p4: 33000 } }, 0.053],
      // 440 Hz だけ × エンベロープ(A を m2 の X へ)
      [{ drop: ['p1'], dropWires: ['w3'], wires: [w('q1', [4, 2], [7, 2]), w('q2', [7, 2], [7, 3])] }, 0.078],
      // A と B を 10 kΩ 2 本で混ぜて × エンベロープ
      [{ drop: ['p1'], dropWires: ['w2', 'w3'], parts: [{ id: 'q1', type: 'resistor', x: 4, y: 2, rot: 0, value: 10000 }, { id: 'q2', type: 'resistor', x: 4, y: 4, rot: 0, value: 10000 }],
        wires: [w('q3', [1, 2], [4, 2]), w('q4', [6, 2], [7, 2]), w('q5', [7, 2], [7, 3]), w('q6', [4, 8], [4, 4]), w('q7', [6, 4], [7, 4]), w('q8', [7, 4], [7, 3])] }, 0.064],
      // エンベロープなし(A × B をそのまま OUT へ)
      [{ drop: ['p2', 'p3', 'p4'], dropWires: ['w4', 'w5', 'w6', 'w7', 'w8'], wires: [w('q1', [7, 3], [14, 3]), w('q2', [14, 3], [14, 4])] }, 0.364],
    ];
    for (const [o, e] of cases) check(st, o, e, false);
  });
  it('通らない: 面 99 の形のエンベロープ(1 kΩ・10 µF・10 kΩ)', () => {
    // スイッチの先 → 1 kΩ → ENV、ENV と GND の間に 10 µF(右)と 10 kΩ
    const o: Edit = {
      drop: ['p3'], dropWires: ['w5'], vals: { p4: 10000 },
      parts: [{ id: 'q1', type: 'resistor', x: 8, y: 6, rot: 0, value: 1000 }, { id: 'q2', type: 'capacitor', x: 12, y: 8, rot: 90, value: 1e-5 }],
      wires: [w('q3', [7, 6], [8, 6]), w('q4', [10, 8], [12, 8])],
    };
    check(st, o, 0.259, false);
  });
  it('合格', () => {
    check(st, { vals: { p3: 2.2e-5, p4: 10000 } }, 0, true);
    check(st, { vals: { p4: 18000 } }, 0.025, true);
    check(st, { vals: { p4: 27000 } }, 0.027, true);
    // 掛ける順を変える(A × ENV、その結果 × B)。ENV は上を回して m1 の Y へ、B は m2 の Y へ
    const reorder: Edit = {
      dropWires: ['w3', 'w6', 'w7'],
      wires: [w('q1', [10, 6], [10, 1]), w('q2', [10, 1], [3, 1]), w('q3', [3, 1], [3, 4]), w('q4', [3, 4], [4, 4]), w('q5', [4, 8], [4, 5]), w('q6', [4, 5], [11, 5])],
    };
    check(st, reorder, 0.005, true);
  });
});
