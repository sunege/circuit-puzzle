// AM ラジオの面 86〜88(T220): 想定解の誤差 0 と、通らない盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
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
const errorOf = (stageId: number, b: BoardState): number => {
  const ev = evaluateBoard(getStage(stageId), b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const solution = (id: number): BoardState => {
  const st = getStage(id);
  return withFixedParts(st.fixedParts, st.reference, st.fixedWires);
};

// 面 86・87: タンクの上の点 (6,8) から (12,8) へ配線し、OUT (12,6) へ。素子は (12,8)〜(12,10)。
const tankWires = [w('t1', [6, 8], [12, 8]), w('t2', [12, 8], [12, 6])];
const cap86 = (farads: number | null): BoardState =>
  board(86, farads === null ? [] : [{ id: 'c1', type: 'capacitor', x: 12, y: 8, rot: 90, value: farads }], tankWires);
const varcap87 = (setting: number): BoardState =>
  board(87, [{ id: 'c1', type: 'varcap', x: 12, y: 8, rot: 90, value: 1e-6, setting }], tankWires);

describe('面 86 電波をつかまえる', () => {
  const st = getStage(86);
  it('定義: envelope・0.05・fromS 0.002、刻み 2e-7、コンデンサ 1 つ、盤 15×11', () => {
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.05, fromS: 0.002 });
    expect([st.dtS, st.durationS]).toEqual([2e-7, 0.006]);
    expect(st.limits).toEqual({ capacitor: 1 });
    expect(st.board).toEqual({ cols: 15, rows: 11 });
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy(); // dtS 2e-7・0.006 s
  });
  it('想定解 0.47 µF は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(86));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('通らないもの: 0.33 µF 0.298・0.68 µF 0.323・1 µF 0.346・コンデンサなし 0.343', () => {
    expect(errorOf(86, cap86(0.33e-6))).toBeCloseTo(0.298, 2);
    expect(errorOf(86, cap86(0.68e-6))).toBeCloseTo(0.323, 2);
    expect(errorOf(86, cap86(1e-6))).toBeCloseTo(0.346, 2);
    expect(errorOf(86, cap86(null))).toBeCloseTo(0.343, 2);
    expect(evaluateBoard(st, cap86(0.33e-6)).judge?.passed).toBe(false);
  });
});

describe('面 87 つまみで局を選ぶ', () => {
  const st = getStage(87);
  it('定義: envelope・0.08、可変コンデンサ 1 つ、アンテナは A 局と B 局', () => {
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.08, fromS: 0.002 });
    expect(st.limits).toEqual({ varcap: 1 });
    expect(st.fixedParts.find((p) => p.type === 'acSource')?.params?.extra?.hz).toBe(40000);
  });
  it('想定解 0.255 は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(87));
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('既定の 0.5(0.287)・A 局の 0.67(0.135)・0.22(0.104)・0.29(0.117)は不合格、0.23・0.28 は合格', () => {
    expect(errorOf(87, varcap87(0.5))).toBeCloseTo(0.287, 2);
    expect(errorOf(87, varcap87(0.67))).toBeCloseTo(0.135, 2);
    expect(errorOf(87, varcap87(0.22))).toBeCloseTo(0.104, 2);
    expect(errorOf(87, varcap87(0.29))).toBeCloseTo(0.117, 2);
    for (const s of [0.5, 0.67, 0.22, 0.29]) expect(evaluateBoard(st, varcap87(s)).judge?.passed).toBe(false);
    for (const s of [0.23, 0.28]) expect(evaluateBoard(st, varcap87(s)).judge?.passed).toBe(true);
  });
});

describe('面 88 声を取り出す', () => {
  const st = getStage(88);
  // 想定解: ダイオード (8,8)→(10,8)、(10,8)〜(12,8)、OUT (12,6)、コンデンサ (12,8)、抵抗 (13,8)
  const detector = (c: number, r: number, diode = true): BoardState => {
    const parts: PlacedPart[] = [
      { id: 'p2', type: 'capacitor', x: 12, y: 8, rot: 90, value: c },
      { id: 'p3', type: 'resistor', x: 13, y: 8, rot: 90, value: r },
    ];
    if (diode) parts.push({ id: 'p1', type: 'diode', x: 8, y: 8, rot: 0 });
    const wires = [w('a', [12, 8], [12, 6]), w('b', [12, 8], [13, 8])];
    wires.push(diode ? w('c', [10, 8], [12, 8]) : w('c', [8, 8], [12, 8]));
    return board(88, parts, wires);
  };
  it('定義: waveform・0.25・fromS 0.002・sound、ダイオード・コンデンサ・抵抗が 1 つずつ', () => {
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.25, precision: 0.08, fromS: 0.002 });
    expect(st.sound).toBe(true);
    expect(st.limits).toEqual({ diode: 1, capacitor: 1, resistor: 1 });
  });
  it('想定解は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(88));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
    expect(errorOf(88, detector(1e-7, 2000))).toBe(0);
  });
  it('許容幅 25%: 1 kΩ 0.148 は合格、10 kΩ 0.293・20 kΩ 0.473・1 µF 0.264・10 µF 0.421・ダイオードなし 0.736 は不合格', () => {
    expect(errorOf(88, detector(1e-7, 1000))).toBeCloseTo(0.148, 2);
    expect(errorOf(88, detector(1e-7, 10000))).toBeCloseTo(0.293, 2);
    expect(errorOf(88, detector(1e-7, 20000))).toBeCloseTo(0.473, 2);
    expect(errorOf(88, detector(1e-6, 2000))).toBeCloseTo(0.264, 2);
    expect(errorOf(88, detector(1e-5, 2000))).toBeCloseTo(0.421, 2);
    expect(errorOf(88, detector(1e-7, 2000, false))).toBeCloseTo(0.736, 2);
    expect(errorOf(88, detector(4.7e-7, 2000))).toBeCloseTo(0.163, 2);
    expect(evaluateBoard(st, detector(1e-7, 1000)).judge?.passed).toBe(true);
    expect(evaluateBoard(st, detector(4.7e-7, 2000)).judge?.passed).toBe(true);
    for (const b of [detector(1e-7, 10000), detector(1e-7, 20000), detector(1e-6, 2000), detector(1e-5, 2000), detector(1e-7, 2000, false)]) {
      expect(evaluateBoard(st, b).judge?.passed).toBe(false);
    }
  });
});
