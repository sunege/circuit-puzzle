// AM ラジオの面 91 ボス「遠くの局」(T222): 想定解の誤差 0 と、通らない盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';

const st = getStage(91);
const ref = st.reference;
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const run = (b: BoardState) => evaluateBoard(st, withFixedParts(st.fixedParts, b, st.fixedWires));
const errorOf = (b: BoardState): number => {
  const ev = run(b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const tuned = (setting: number): BoardState => ({
  parts: ref.parts.map((p) => (p.type === 'varcap' ? { ...p, setting } : p)),
  wires: ref.wires,
});
const valued = (partId: string, value: number): BoardState => ({
  parts: ref.parts.map((p): PlacedPart => (p.id === partId ? { ...p, value } : p)),
  wires: ref.wires,
});
// 面 89 の想定解(可変コンデンサ 0.663 → ダイオード → OUT、0.1 µF と 2 kΩ)をそのまま写した盤面。増幅なし。
const germanium = (setting: number): BoardState => ({
  parts: [
    { id: 'p1', type: 'varcap', x: 9, y: 10, rot: 90, value: 1e-6, setting },
    { id: 'p4', type: 'diode', x: 9, y: 10, rot: 0 },
    ref.parts.find((p) => p.id === 'p5') as PlacedPart,
    ref.parts.find((p) => p.id === 'p6') as PlacedPart,
  ],
  wires: [w('a', [5, 10], [7, 10]), w('b', [7, 10], [9, 10]), w('c', [11, 10], [17, 10]), w('d', [17, 10], [17, 6]), w('e', [17, 10], [18, 10])],
});

describe('面 91 ボス: 遠くの局', () => {
  it('定義: waveform・0.25・fromS 0.002、部品の数の制限なし、固定はアンテナ(C 局と B 局 200 Ω)とコイル 88 µH、盤 20×13', () => {
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.25, precision: 0.08, fromS: 0.002 });
    expect([st.dtS, st.durationS]).toEqual([2e-7, 0.006]);
    expect(st.sound).toBe(true);
    expect(st.limits).toBeUndefined();
    expect(st.board).toEqual({ cols: 20, rows: 13 });
    const src = st.fixedParts.find((p) => p.type === 'acSource');
    expect(src?.params?.hz).toBe(20000);
    expect(src?.params?.extra?.hz).toBe(40000);
    expect(st.fixedParts.find((p) => p.type === 'resistor')?.value).toBe(200);
    expect(st.fixedParts.find((p) => p.type === 'inductor')?.value).toBe(8.8e-5);
    expect(st.fixedWires).toEqual([]);
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解(調整 0.857)は誤差 0 で合格し、焼けない', () => {
    const ev = run(ref);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('許容幅 25%: つまみ 0.838(0.167)・0.874(0.171)は合格、0.826(0.343)・0.882(0.301)は不合格', () => {
    expect(errorOf(tuned(0.838))).toBeCloseTo(0.167, 2);
    expect(errorOf(tuned(0.874))).toBeCloseTo(0.171, 2);
    expect(errorOf(tuned(0.826))).toBeCloseTo(0.343, 2);
    expect(errorOf(tuned(0.882))).toBeCloseTo(0.301, 2);
    for (const s of [0.838, 0.874]) expect(run(tuned(s)).judge?.passed).toBe(true);
    for (const s of [0.826, 0.882]) expect(run(tuned(s)).judge?.passed).toBe(false);
  });
  it('通らないもの: 面 89 の想定解の丸写し(0.663 で 1.093・OUT 0 V)、増幅なし(同調を合わせても 0 V)', () => {
    expect(errorOf(germanium(0.663))).toBeCloseTo(1.093, 2);
    expect(run(germanium(0.663)).judge?.passed).toBe(false);
    expect(run(germanium(0.857)).judge?.passed).toBe(false);
  });
  it('通らないもの: B 局の 0.255(0.499)・21 倍の 20 kΩ(1.260)・5.7 倍の 4.7 kΩ(0.668)', () => {
    expect(errorOf(tuned(0.255))).toBeCloseTo(0.499, 2);
    expect(errorOf(valued('p3', 20000))).toBeCloseTo(1.26, 2);
    expect(errorOf(valued('p3', 4700))).toBeCloseTo(0.668, 2);
    for (const b of [tuned(0.255), valued('p3', 20000), valued('p3', 4700)]) expect(run(b).judge?.passed).toBe(false);
  });
});
