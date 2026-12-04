// AM ラジオの面 86〜88(T220): 想定解の誤差 0 と、通らない盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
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
  it('定義: envelope・0.05・fromS 0.01、刻み 1e-6、コンデンサ 1 つ、盤 15×11', () => {
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.05, fromS: 0.01 });
    expect([st.dtS, st.durationS]).toEqual([1e-6, 0.03]);
    expect(st.limits).toEqual({ capacitor: 1 });
    expect(st.board).toEqual({ cols: 15, rows: 11 });
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解 0.47 µF は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(86));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('通らないもの: 0.33 µF 0.297・0.68 µF 0.322・1 µF 0.345・コンデンサなし 0.343', () => {
    expect(errorOf(86, cap86(0.33e-6))).toBeCloseTo(0.297, 2);
    expect(errorOf(86, cap86(0.68e-6))).toBeCloseTo(0.322, 2);
    expect(errorOf(86, cap86(1e-6))).toBeCloseTo(0.345, 2);
    expect(errorOf(86, cap86(null))).toBeCloseTo(0.343, 2);
    expect(evaluateBoard(st, cap86(0.33e-6)).judge?.passed).toBe(false);
  });
});

describe('面 87 つまみで局を選ぶ', () => {
  const st = getStage(87);
  it('定義: envelope・0.08、可変コンデンサ 1 つ、アンテナは A 局と B 局', () => {
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.08, fromS: 0.01 });
    expect(st.limits).toEqual({ varcap: 1 });
    expect(st.fixedParts.find((p) => p.type === 'acSource')?.params?.extra?.hz).toBe(8000);
  });
  it('想定解 0.255 は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(87));
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('既定の 0.5(0.286)・A 局の 0.67(0.135)・0.22(0.102)・0.29(0.115)は不合格、0.23(0.065)・0.28(0.075)は合格', () => {
    expect(errorOf(87, varcap87(0.5))).toBeCloseTo(0.286, 2);
    expect(errorOf(87, varcap87(0.67))).toBeCloseTo(0.135, 2);
    expect(errorOf(87, varcap87(0.22))).toBeCloseTo(0.102, 2);
    expect(errorOf(87, varcap87(0.29))).toBeCloseTo(0.115, 2);
    expect(errorOf(87, varcap87(0.23))).toBeCloseTo(0.065, 2);
    expect(errorOf(87, varcap87(0.28))).toBeCloseTo(0.075, 2);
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
  it('定義: waveform・0.05・fromS 0.01・sound、ダイオード・コンデンサ・抵抗が 1 つずつ', () => {
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.05, fromS: 0.01 });
    expect(st.sound).toBe(true);
    expect(st.limits).toEqual({ diode: 1, capacitor: 1, resistor: 1 });
  });
  it('想定解は誤差 0 で合格', () => {
    const ev = evaluateBoard(st, solution(88));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
    expect(errorOf(88, detector(1e-7, 10000))).toBe(0);
  });
  it('通らないもの: 1 kΩ 0.508・100 kΩ 0.465・1 µF 0.262・10 µF 0.417・ダイオードなし 0.752', () => {
    expect(errorOf(88, detector(1e-7, 1000))).toBeCloseTo(0.508, 2);
    expect(errorOf(88, detector(1e-7, 100000))).toBeCloseTo(0.465, 2);
    expect(errorOf(88, detector(1e-6, 10000))).toBeCloseTo(0.262, 2);
    expect(errorOf(88, detector(1e-5, 10000))).toBeCloseTo(0.417, 2);
    expect(errorOf(88, detector(1e-7, 10000, false))).toBeCloseTo(0.752, 2);
    expect(evaluateBoard(st, detector(1e-7, 1000)).judge?.passed).toBe(false);
  });
});
