// DC-DC コンバータの面(T308・T309): 面 113 PWM・114 刻む・115 降圧・116 同期整流・117 昇圧・118 反転の想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import type { StageDef } from './types';
import { validateStage } from './validate';

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const solution = (st: StageDef): BoardState => withFixedParts(st.fixedParts, st.reference, st.fixedWires);
const errorOf = (st: StageDef, b: BoardState): number => {
  const ev = evaluateBoard(st, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const passes = (st: StageDef, b: BoardState): boolean => evaluateBoard(st, b).judge?.passed === true;
/** 想定解の部品・配線を、部品の差し替え・配線の追加と削除で変えて組む。 */
function variant(st: StageDef, o: { value?: Record<string, number>; drop?: string[]; dropWires?: string[]; parts?: PlacedPart[]; wires?: Wire[] }): BoardState {
  const parts = st.reference.parts.filter((p) => !(o.drop ?? []).includes(p.id)).map((p) => (o.value && p.id in o.value ? { ...p, value: o.value[p.id] } : p));
  const wires = st.reference.wires.filter((x) => !(o.dropWires ?? []).includes(x.id));
  return withFixedParts(st.fixedParts, { parts: [...parts, ...(o.parts ?? [])], wires: [...wires, ...(o.wires ?? [])] }, st.fixedWires);
}
const solves = (st: StageDef): void => {
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  expect(st.fixedParts[0]).toMatchObject({ type: 'battery', value: 9 });
  expect(st.fixedParts[1].params).toEqual({ amplitude: 4.5, offset: 4.5, hz: 1000, wave: 'triangle' });
  expect(st.dtS).toBe(1e-5);
  const ev = evaluateBoard(st, solution(st));
  expect(ev.issues).toEqual([]);
  expect(ev.burned).toEqual([]);
  expect(ev.judge?.error).toBe(0);
  expect(ev.judge?.passed).toBe(true);
};
/** (誤差, 合否) になる盤。 */
function expectCase(st: StageDef, b: BoardState, error: number, ok: boolean): void {
  expect(errorOf(st, b)).toBeCloseTo(error, 2);
  expect(passes(st, b)).toBe(ok);
}

describe('面 113 PWM を作る', () => {
  const st = getStage(113);
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.05 });
    expect(st.durationS).toBe(0.005);
  });
  it('通らない: 分圧の値の違い(部品セットの値)', () => {
    expectCase(st, variant(st, { value: { p1: 10000 } }), 0.4035, false);
    expectCase(st, variant(st, { value: { p1: 10000, p2: 20000 } }), 0.5831, false);
    expectCase(st, variant(st, { value: { p2: 4700 } }), 0.3742, false);
  });
  it('通らない: 22 kΩ / 10 kΩ(部品セットにない値なので自由な面にして確かめる)', () => {
    const free = withoutKit(st);
    expectCase(free, variant(free, { value: { p1: 22000 } }), 0.1414, false);
  });
  it('合格: 2 kΩ / 1 kΩ(同じ比)', () => {
    const free = withoutKit(st);
    expectCase(free, variant(free, { value: { p1: 2000, p2: 1000 } }), 0, true);
  });
  it('通らない: 比較器の + − が逆・REF を GND', () => {
    // REF を + へ、三角波を − へつなぎ替える
    const swapped = variant(st, {
      dropWires: ['w4', 'w7'],
      wires: [w('z1', [5, 4], [6, 4]), w('z2', [6, 4], [6, 6]), w('z3', [6, 6], [7, 6]), w('z4', [5, 8], [11, 8]), w('z5', [11, 8], [11, 3]), w('z6', [11, 3], [7, 3]), w('z7', [7, 3], [7, 4]), w('z8', [5, 10], [5, 8])],
    });
    // w6(三角波 → y=6)は z8 に置き換える
    const noW6 = { ...swapped, wires: swapped.wires.filter((x) => x.id !== 'w6') };
    expectCase(st, noW6, 1.0, false);
    const grounded = variant(st, { wires: [w('z1', [6, 4], [6, 12])] });
    expectCase(st, grounded, 0.5679, false);
  });
});

describe('面 114 スイッチで刻む', () => {
  const st = getStage(114);
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.05 });
  });
  it('通らない: FET(N)を上に・下に、g を OUT に直接', () => {
    expectCase(st, variant(st, { drop: ['p1'], parts: [{ id: 'q1', type: 'nmos', x: 11, y: 5, rot: 0 }] }), 0.858, false);
    const low = variant(st, {
      drop: ['p1'],
      dropWires: ['w1', 'w2'],
      parts: [{ id: 'q1', type: 'nmos', x: 11, y: 7, rot: 0 }],
      wires: [w('z1', [11, 5], [11, 7]), w('z2', [13, 8], [13, 12])],
    });
    expectCase(st, low, 0.5745, false);
    const direct = variant(st, { drop: ['p1'], dropWires: ['w1', 'w2'], wires: [w('z1', [11, 5], [11, 6]), w('z2', [11, 6], [13, 6])] });
    expectCase(st, direct, 1.4116, false);
  });
  it('合格: FET(P)のドレインとソースが逆(左右対称の模型)', () => {
    // ソースを OUT に、ドレインを 9 V に
    const swapped = variant(st, {
      drop: ['p1'],
      dropWires: ['w1', 'w2'],
      parts: [{ id: 'q1', type: 'pmos', x: 11, y: 8, rot: 0 }],
      wires: [w('z1', [11, 5], [11, 8]), w('z2', [13, 6], [13, 7]), w('z3', [13, 9], [15, 9]), w('z4', [15, 9], [15, 2]), w('z5', [15, 2], [5, 2])],
    });
    expectCase(st, swapped, 0, true);
  });
});

describe('面 115 コイルでならす', () => {
  const st = getStage(115);
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.03 });
    expect([st.durationS, st.fastWave]).toEqual([0.2, true]);
  });
  it('通らない: コイルとコンデンサの値の違い', () => {
    expectCase(st, variant(st, { value: { p1: 0.047 } }), 0.0471, false);
    expectCase(st, variant(st, { value: { p1: 0.22 } }), 0.074, false);
    expectCase(st, variant(st, { value: { p3: 4.7e-5 } }), 0.0594, false);
    expectCase(st, variant(st, { value: { p3: 2.2e-4 } }), 0.0748, false);
  });
  it('通らない: ダイオードなし・逆向き・コンデンサなし', () => {
    expectCase(st, variant(st, { drop: ['p2'], dropWires: ['w2', 'w3'] }), 0.5639, false);
    const reversed = variant(st, { drop: ['p2'], parts: [{ id: 'q2', type: 'diode', x: 14, y: 8, rot: 90 }] });
    expectCase(st, reversed, 0.5762, false);
    expectCase(st, variant(st, { drop: ['p3'], dropWires: ['w4', 'w5'] }), 0.2031, false);
  });
  it('通らない: コンデンサを SW と GND の間に(ショート)', () => {
    const b = variant(st, { drop: ['p2', 'p3'], dropWires: ['w4', 'w5'], parts: [{ id: 'q3', type: 'capacitor', x: 14, y: 8, rot: 90, value: 1e-4 }] });
    expect(passes(st, b)).toBe(false);
  });
});

describe('面 116 ダイオードを FET に', () => {
  const st = getStage(116);
  const nmosAt = (rot: 0 | 180): PlacedPart => (rot === 0 ? { id: 'a1', type: 'nmos', x: 11, y: 9, rot: 0 } : { id: 'a1', type: 'nmos', x: 13, y: 9, rot: 180 });
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.03 });
    expect([st.durationS, st.fastWave]).toEqual([0.2, true]);
  });
  it('想定解で比較器の出力が ±9 V を超えず、火花の警告が出ない', () => {
    const ev = evaluateBoard(st, solution(st));
    expect(ev.sim?.spark).toBeNull();
    expect(ev.sim?.warnings).toEqual([]);
    const g = ev.sim?.voltages[ev.pointNodes?.['10,5'] ?? 0] ?? new Float64Array();
    expect(Math.max(...g.map(Math.abs))).toBeLessThan(9.1);
  });
  it('通らない: ダイオードのまま・何も置かない', () => {
    const diode = variant(st, {
      drop: ['p1'],
      dropWires: ['w1', 'w2', 'w3'],
      parts: [{ id: 'a1', type: 'diode', x: 14, y: 10, rot: 270 }],
      wires: [w('z1', [14, 6], [14, 8]), w('z2', [14, 10], [14, 12])],
    });
    expectCase(st, diode, 0.1359, false);
    expectCase(st, variant(st, { drop: ['p1'], dropWires: ['w1', 'w2', 'w3'] }), 0.5409, false);
  });
  it('通らない: FET(P)を下に(貫通電流でショート)', () => {
    const b = variant(st, { drop: ['p1'], parts: [{ id: 'a1', type: 'pmos', x: 11, y: 9, rot: 0 }] });
    expect(passes(st, b)).toBe(false);
    expect(evaluateBoard(st, b).sim?.short).not.toBeNull();
  });
  it('合格: ダイオードと FET(N)の両方・FET(N)のドレインとソースが逆', () => {
    const both = variant(st, {
      parts: [{ id: 'a2', type: 'diode', x: 14, y: 10, rot: 270 }],
      wires: [w('z1', [14, 6], [14, 8]), w('z2', [14, 10], [14, 12])],
    });
    expectCase(st, both, 0, true);
    // 180 度回すと、ゲートは右、(11,8) がソース・(11,10) がドレインになる
    const swapped = variant(st, {
      drop: ['p1'],
      dropWires: ['w1', 'w2', 'w3'],
      parts: [nmosAt(180)],
      wires: [w('z1', [11, 5], [13, 9]), w('z2', [13, 6], [11, 8]), w('z3', [11, 10], [11, 12])],
    });
    expectCase(st, swapped, 0, true);
  });
});

describe('面 117 昇圧', () => {
  const st = getStage(117);
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.05 });
    expect([st.durationS, st.fastWave]).toEqual([0.2, true]);
    expect(st.kit?.transistor?.types).toEqual(['nmos']);
  });
  it('通らない: コイルとコンデンサの値の違い', () => {
    expectCase(st, variant(st, { value: { p1: 0.047 } }), 0.0976, false);
    expectCase(st, variant(st, { value: { p1: 0.22 } }), 0.0782, false);
    expectCase(st, variant(st, { value: { p4: 4.7e-5 } }), 0.0909, false);
    expectCase(st, variant(st, { value: { p4: 2.2e-4 } }), 0.1022, false);
  });
  it('通らない: FET なし・ダイオードが逆・コンデンサなし', () => {
    expectCase(st, variant(st, { drop: ['p2'], dropWires: ['w1', 'w2'] }), 0.4188, false);
    const reversed = variant(st, { drop: ['p3'], parts: [{ id: 'a1', type: 'diode', x: 18, y: 4, rot: 180 }] });
    expectCase(st, reversed, 0.7156, false);
    expectCase(st, variant(st, { drop: ['p4'], dropWires: ['w8'] }), 0.6329, false);
  });
});

describe('面 118 マイナスを作る', () => {
  const st = getStage(118);
  it('定義と想定解(誤差 0)', () => {
    solves(st);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.04 });
    expect([st.durationS, st.fastWave]).toEqual([0.2, true]);
  });
  it('通らない: コイルとコンデンサの値の違い', () => {
    expectCase(st, variant(st, { value: { p1: 0.047 } }), 0.0591, false);
    expectCase(st, variant(st, { value: { p1: 0.22 } }), 0.0772, false);
    expectCase(st, variant(st, { value: { p3: 4.7e-5 } }), 0.0542, false);
    expectCase(st, variant(st, { value: { p3: 2.2e-4 } }), 0.0769, false);
  });
  it('通らない: ダイオードが逆・降圧の形・コンデンサなし', () => {
    const reversed = variant(st, { drop: ['p2'], parts: [{ id: 'a1', type: 'diode', x: 14, y: 6, rot: 0 }] });
    expectCase(st, reversed, 2.2694, false);
    const buck = variant(st, {
      drop: ['p1', 'p2'],
      dropWires: ['w1', 'w2'],
      parts: [
        { id: 'a1', type: 'inductor', x: 14, y: 6, rot: 0, value: 0.1 },
        { id: 'a2', type: 'diode', x: 14, y: 10, rot: 270 },
      ],
      wires: [w('z1', [14, 6], [14, 8]), w('z2', [14, 10], [14, 12])],
    });
    expectCase(st, buck, 1.3491, false);
    expectCase(st, variant(st, { drop: ['p3'], dropWires: ['w4', 'w5'] }), 0.4962, false);
  });
  it('出力は約 −3.2 V', () => {
    const ev = evaluateBoard(st, solution(st));
    const v = ev.sim?.voltages[ev.pointNodes?.['18,6'] ?? 0];
    expect(v?.[v.length - 1]).toBeCloseTo(-3.22, 1);
  });
});
