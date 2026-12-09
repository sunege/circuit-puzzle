// シンセサイザーの面 92〜94(T228): 想定解の誤差 0 と、通らない盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const board = (stageId: number, parts: PlacedPart[], wires: Wire[]): BoardState => {
  const st = getStage(stageId);
  return withFixedParts(st.fixedParts, { parts, wires }, st.fixedWires);
};
const run = (stageId: number, b: BoardState) => evaluateBoard(getStage(stageId), b);
const errorOf = (stageId: number, b: BoardState): number => {
  const ev = run(stageId, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const solution = (id: number): BoardState => {
  const st = getStage(id);
  return withFixedParts(st.fixedParts, st.reference, st.fixedWires);
};

describe('面 92 ソの音を出す', () => {
  const st = getStage(92);
  const rc = (r: number, c: number): BoardState =>
    board(
      92,
      [
        { id: 'p1', type: 'resistor', x: 8, y: 4, rot: 90, value: r },
        { id: 'p2', type: 'capacitor', x: 9, y: 6, rot: 0, value: c },
      ],
      st.reference.wires,
    );
  it('定義: oscillation・fromS 0.01・0.05、刻み 1e-5、音の面(soundScaleV 9)、抵抗 1・コンデンサ 1', () => {
    expect(st.judge).toEqual({ type: 'oscillation', fromS: 0.01, tolerance: 0.05 });
    expect([st.durationS, st.dtS, st.sound, st.soundScaleV]).toEqual([0.03, 1e-5, true, 9]);
    expect(st.limits).toEqual({ resistor: 1, capacitor: 1 });
    expect(st.debut).toEqual({ 'resistor:13000': 1, 'capacitor:1e-7': 1 });
    expect(st.markers).toHaveLength(1);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(13 kΩ と 0.1 µF)は誤差 0 で合格', () => {
    const ev = run(92, solution(92));
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('通らない: 12 kΩ(0.083)・15 kΩ(0.133)・11 kΩ(0.182)・10 µF(1)', () => {
    expect(errorOf(92, rc(12000, 1e-7))).toBeCloseTo(0.083, 2);
    expect(errorOf(92, rc(15000, 1e-7))).toBeCloseTo(0.133, 2);
    expect(errorOf(92, rc(11000, 1e-7))).toBeCloseTo(0.182, 2);
    expect(errorOf(92, rc(13000, 1e-5))).toBeCloseTo(1, 2);
    for (const [r, c] of [[12000, 1e-7], [15000, 1e-7], [11000, 1e-7], [13000, 1e-5]]) expect(run(92, rc(r, c)).judge?.passed).toBe(false);
  });
  it('抵抗 × 容量が同じなら合格(9.1 kΩ と 0.15 µF は 0.044、1.3 kΩ と 1 µF は 0.001)', () => {
    expect(errorOf(92, rc(9100, 1.5e-7))).toBeCloseTo(0.044, 2);
    expect(errorOf(92, rc(1300, 1e-6))).toBeCloseTo(0.001, 2);
    expect(run(92, rc(9100, 1.5e-7)).judge?.passed).toBe(true);
  });
});

describe('面 93 ラに合わせる', () => {
  const st = getStage(93);
  const tuned = (setting: number): BoardState => board(93, [{ id: 'p1', type: 'pot', x: 8, y: 6, rot: 90, value: 10000, setting }], []);
  it('定義: oscillation・fromS 0.01・0.03、可変抵抗 1 つ、10 kΩ と 0.1 µF は固定', () => {
    expect(st.judge).toEqual({ type: 'oscillation', fromS: 0.01, tolerance: 0.03 });
    expect(st.limits).toEqual({ pot: 1 });
    expect(st.fixedParts.find((p) => p.id === 'f5')?.value).toBe(10000);
    expect(st.fixedParts.find((p) => p.id === 'f6')?.value).toBe(1e-7);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(つまみ 0.15)は誤差 0 で合格し、精度の星が付く。0.14 も誤差 0', () => {
    const ev = run(93, solution(93));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.stars.precision).toBe(true);
    expect(errorOf(93, tuned(0.14))).toBeCloseTo(0, 4);
  });
  it('通らない: 0.5(0.240)・0.1(0.036)・0.18(0.034)・可変抵抗なし(0.140)・両端(0.430)・13 kΩ 1 本(0.123)', () => {
    expect(errorOf(93, tuned(0.5))).toBeCloseTo(0.24, 2);
    expect(errorOf(93, tuned(0.1))).toBeCloseTo(0.036, 2);
    expect(errorOf(93, tuned(0.18))).toBeCloseTo(0.034, 2);
    expect(errorOf(93, board(93, [], [w('x1', [8, 6], [9, 6])]))).toBeCloseTo(0.14, 2);
    // 両端を使う(足す抵抗は 10 kΩ 全体): 可変抵抗を逆さにして b を (8,6)、a を (8,8) から (9,7) へ
    const both = board(93, [{ id: 'p1', type: 'pot', x: 8, y: 8, rot: 270, value: 10000, setting: 0.15 }], [w('x1', [8, 8], [8, 7]), w('x2', [8, 7], [9, 7])]);
    expect(errorOf(93, both)).toBeCloseTo(0.43, 2);
    const r13 = board(93, [{ id: 'p1', type: 'resistor', x: 8, y: 6, rot: 90, value: 3000 }], [w('x1', [8, 8], [9, 7])]);
    // 置ける上限にない抵抗なので、上限を抵抗 1 つにした面で評価する
    const ev13 = evaluateBoard({ ...st, limits: { resistor: 1 } }, r13);
    expect(ev13.issues).toEqual([]);
    expect(ev13.judge?.error).toBeCloseTo(0.123, 2);
    for (const s of [0.5, 0.1, 0.18]) expect(run(93, tuned(s)).judge?.passed).toBe(false);
  });
  it('合格は 0.12〜0.17', () => {
    for (const s of [0.12, 0.17]) expect(run(93, tuned(s)).judge?.passed).toBe(true);
  });
});

describe('面 94 細い音(パルス波)', () => {
  const st = getStage(94);
  const tuned = (setting: number): BoardState => ({
    parts: st.reference.parts.map((p) => (p.type === 'pot' ? { ...p, setting } : p)),
    wires: st.reference.wires,
  });
  it('定義: waveform・fromS 0.012・0.25・precision 0.08、刻み 1e-5、三角波 250 Hz ±5 V と電池 9 V は固定', () => {
    expect(st.judge).toEqual({ type: 'waveform', fromS: 0.012, tolerance: 0.25, precision: 0.08 });
    expect([st.durationS, st.dtS, st.soundScaleV]).toEqual([0.024, 1e-5, 9]);
    expect(st.limits).toEqual({ opamp: 1, pot: 1 });
    expect(st.debut).toEqual({ opamp: 1, 'pot:10000': 1 });
    expect(st.fixedParts.find((p) => p.type === 'acSource')?.params).toEqual({ amplitude: 5, hz: 250, wave: 'triangle' });
    expect(st.fixedParts.find((p) => p.type === 'battery')?.value).toBe(9);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(つまみ 0.72)は誤差 0 で合格', () => {
    const ev = run(94, solution(94));
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('通らない: 0.5(0.459)・0.64(0.283)・0.8(0.283)・− を GND に(0.512)。0.66〜0.78 は合格', () => {
    expect(errorOf(94, tuned(0.5))).toBeCloseTo(0.459, 2);
    expect(errorOf(94, tuned(0.64))).toBeCloseTo(0.283, 2);
    expect(errorOf(94, tuned(0.8))).toBeCloseTo(0.283, 2);
    for (const s of [0.5, 0.64, 0.8]) expect(run(94, tuned(s)).judge?.passed).toBe(false);
    for (const s of [0.66, 0.78]) expect(run(94, tuned(s)).judge?.passed).toBe(true);
    const grounded: BoardState = { parts: st.reference.parts.filter((p) => p.type === 'opamp'), wires: [w('x1', [9, 8], [9, 6]), w('x2', [9, 4], [9, 3]), w('x3', [9, 3], [3, 3]), w('x4', [3, 3], [3, 10])] };
    expect(errorOf(94, grounded)).toBeCloseTo(0.512, 2);
  });
});
