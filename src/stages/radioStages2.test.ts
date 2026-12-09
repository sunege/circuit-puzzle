// AM ラジオの面 89・90(T221): 想定解の誤差 0 と、通らない盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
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
const run = (stageId: number, b: BoardState) => {
  const st = getStage(stageId);
  return evaluateBoard(st, withFixedParts(st.fixedParts, b, st.fixedWires));
};
const errorOf = (stageId: number, b: BoardState): number => {
  const ev = run(stageId, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};

describe('面 89 ゲルマラジオ', () => {
  const st = getStage(89);
  const tuned = (setting: number): BoardState => ({
    parts: st.reference.parts.map((p) => (p.type === 'varcap' ? { ...p, setting } : p)),
    wires: st.reference.wires,
  });
  it('定義: waveform・0.25・fromS 0.002・sound、コイル 88 µH は固定、可変コンデンサ・ダイオード・コンデンサ・抵抗が 1 つずつ', () => {
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.25, precision: 0.08, fromS: 0.002 });
    expect(st.sound).toBe(true);
    expect(st.limits).toEqual({ varcap: 1, diode: 1, capacitor: 1, resistor: 1 });
    expect(st.fixedParts.find((p) => p.type === 'inductor')?.value).toBe(8.8e-5);
    expect(st.fixedParts.find((p) => p.type === 'acSource')?.params?.extra?.hz).toBe(40000);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(調整 0.663)は誤差 0 で合格', () => {
    const ev = run(89, st.reference);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('精度の星 8%(T225): 想定解と調整 0.66 は付き、0.648(誤差 0.171)は合格でも付かない', () => {
    expect(run(89, st.reference).judge?.stars.precision).toBe(true);
    const near = run(89, tuned(0.66));
    expect(near.judge?.error).toBeLessThanOrEqual(0.08);
    expect(near.judge?.stars.precision).toBe(true);
    const far = run(89, tuned(0.648));
    expect(far.judge?.passed).toBe(true);
    expect(far.judge?.stars.precision).toBe(false);
  });
  it('許容幅 25%: 0.648(0.171)・0.676(0.162)は合格、0.636(0.367)・0.688(0.385)・既定の 0.5(0.755)・B 局の 0.255(0.438)は不合格', () => {
    expect(errorOf(89, tuned(0.648))).toBeCloseTo(0.171, 2);
    expect(errorOf(89, tuned(0.676))).toBeCloseTo(0.162, 2);
    expect(errorOf(89, tuned(0.636))).toBeCloseTo(0.367, 2);
    expect(errorOf(89, tuned(0.688))).toBeCloseTo(0.385, 2);
    expect(errorOf(89, tuned(0.5))).toBeCloseTo(0.755, 2);
    expect(errorOf(89, tuned(0.255))).toBeCloseTo(0.438, 2);
    for (const s of [0.648, 0.676]) expect(run(89, tuned(s)).judge?.passed).toBe(true);
    for (const s of [0.636, 0.688, 0.5, 0.255]) expect(run(89, tuned(s)).judge?.passed).toBe(false);
  });
});

describe('面 90 スピーカーで聞く', () => {
  const st = getStage(90);
  const ref = st.reference;
  const without = (partId: string, wireIds: string[], extra: Wire[] = []): BoardState => ({
    parts: ref.parts.filter((p) => p.id !== partId),
    wires: [...ref.wires.filter((x) => !wireIds.includes(x.id)), ...extra],
  });
  const valued = (partId: string, value: number): BoardState => ({
    parts: ref.parts.map((p): PlacedPart => (p.id === partId ? { ...p, value } : p)),
    wires: ref.wires,
  });
  it('定義: waveform・0.25・fromS 0.002・sound、コンデンサ 1・抵抗 3、盤 24×13', () => {
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.25, precision: 0.08, fromS: 0.002 });
    expect(st.sound).toBe(true);
    expect(st.limits).toEqual({ capacitor: 1, resistor: 3 });
    expect(st.board).toEqual({ cols: 24, rows: 13 });
    expect(st.fixedParts.filter((p) => p.type === 'speaker' || p.type === 'npn' || p.type === 'pnp' || p.type === 'opamp')).toHaveLength(4);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解は誤差 0 で合格し、焼けない', () => {
    const ev = run(90, ref);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('許容幅 25%: コンデンサ 1 µF 0.222・0.1 µF 0.114・0.47 µF 0.097 は合格、結合コンデンサなし 0.732・2 kΩ なし 0.947 は不合格', () => {
    expect(errorOf(90, without('p1', ['w1'], [w('x', [11, 10], [13, 8])]))).toBeCloseTo(0.732, 2);
    expect(errorOf(90, without('p2', ['w4']))).toBeCloseTo(0.947, 2);
    expect(errorOf(90, valued('p1', 1e-6))).toBeCloseTo(0.222, 2);
    expect(errorOf(90, valued('p1', 1e-7))).toBeCloseTo(0.114, 2);
    expect(errorOf(90, valued('p1', 4.7e-7))).toBeCloseTo(0.097, 2);
    for (const b of [valued('p1', 1e-6), valued('p1', 1e-7), valued('p1', 4.7e-7)]) expect(run(90, b).judge?.passed).toBe(true);
    for (const b of [without('p1', ['w1'], [w('x', [11, 10], [13, 8])]), without('p2', ['w4'])]) expect(run(90, b).judge?.passed).toBe(false);
  }, 30000);
  it('+ 側の抵抗 1 kΩ 0.110 は合格・10 kΩ 0.273 は不合格、帰りの抵抗 2.2 kΩ 0.126 は合格', () => {
    expect(errorOf(90, valued('p2', 1000))).toBeCloseTo(0.11, 2);
    expect(errorOf(90, valued('p2', 10000))).toBeCloseTo(0.273, 2);
    expect(errorOf(90, valued('p4', 2200))).toBeCloseTo(0.126, 2);
    expect(run(90, valued('p2', 1000)).judge?.passed).toBe(true);
    expect(run(90, valued('p4', 2200)).judge?.passed).toBe(true);
    expect(run(90, valued('p2', 10000)).judge?.passed).toBe(false);
  }, 30000);
  it('帰りの抵抗 20 kΩ(21 倍)・10 kΩ は不合格で、スピーカーが焼ける面もある', () => {
    for (const v of [20000, 10000]) {
      const ev = run(90, valued('p4', v));
      expect(ev.judge?.passed).toBe(false);
    }
    expect(run(90, valued('p4', 20000)).burned.length + run(90, valued('p4', 10000)).burned.length).toBeGreaterThan(0);
  }, 30000);
});
