// 面 id 121(ステージ 117)「出力を見張る」(T311): 想定解と、通らない・通る盤面(値は管理者が本物のシミュレータと判定で確かめたもの)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { withoutKit } from './kitFixture';
import { validateStage } from './validate';

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const st = getStage(121);

/** 想定解の部品・配線を、値の差し替え・削除・追加で変えて組む。 */
function variant(o: { value?: Record<string, number>; drop?: string[]; dropWires?: string[]; parts?: PlacedPart[]; wires?: Wire[] } = {}): BoardState {
  const parts = st.reference.parts.filter((p) => !(o.drop ?? []).includes(p.id)).map((p) => (o.value && p.id in o.value ? { ...p, value: o.value[p.id] } : p));
  const wires = st.reference.wires.filter((x) => !(o.dropWires ?? []).includes(x.id));
  return withFixedParts(st.fixedParts, { parts: [...parts, ...(o.parts ?? [])], wires: [...wires, ...(o.wires ?? [])] }, st.fixedWires);
}

/** 平均の誤差(判定と同じ値)と合否。 */
function expectCase(b: BoardState, error: number, ok: boolean): void {
  const ev = evaluateBoard(st, b);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.error).toBeCloseTo(error, 2);
  expect(ev.judge?.passed).toBe(ok);
}

describe('面 id 121(ステージ 117)出力を見張る', () => {
  it('定義と想定解(誤差 0・焼けない・ショートなし)', () => {
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
    expect(st.judge).toEqual({ type: 'ripple', fromS: 0.05, tolerance: 0.03, rippleMaxV: 0.05 });
    expect([st.durationS, st.dtS, st.fastWave]).toEqual([0.3, 1e-4, undefined]);
    const ev = evaluateBoard(st, variant());
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.warnings).toEqual([]);
    expect(ev.sim?.short).toBeNull();
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    expect(ev.judge?.error).toBeCloseTo(0, 3);
  });

  it('0.15 s で重い負荷がつながっても OUT は 5 V のまま', () => {
    const ev = evaluateBoard(st, variant());
    const out = ev.sim?.voltages[ev.pointNodes?.['22,10'] ?? 0] ?? new Float64Array();
    for (const t of [0.1, 0.2, 0.29]) expect(out[Math.round(t / 1e-4)]).toBeCloseTo(5, 2);
  });

  it('合格: 分圧の比が同じ(22 kΩ / 22 kΩ・4.7 kΩ / 4.7 kΩ)', () => {
    expectCase(variant({ value: { p1: 22000, p2: 22000 } }), 0, true);
    expectCase(variant({ value: { p1: 4700, p2: 4700 } }), 0, true);
  });

  it('通らない: 分圧の比の違い', () => {
    expectCase(variant({ value: { p1: 22000 } }), 0.5999, false);
    expectCase(variant({ value: { p2: 22000 } }), 0.2727, false);
    expectCase(variant({ value: { p1: 4700 } }), 0.265, false);
    expectCase(variant({ value: { p2: 4700 } }), 0.5638, false);
    expect(evaluateBoard(st, variant({ value: { p1: 22000 } })).burned).not.toEqual([]);
  });

  it('通らない: 分圧なし・+ − 逆・分圧をベースから取る', () => {
    // − を OUT に直接
    const direct = variant({ drop: ['p1', 'p2'], dropWires: ['w1', 'w2', 'w3'], wires: [w('z1', [18, 10], [18, 6])] });
    expectCase(direct, 0.5, false);
    // FB を +、VSET を − へ
    const swapped = variant({
      dropWires: ['w7', 'w8'],
      wires: [w('z1', [6, 8], [6, 10]), w('z2', [6, 10], [8, 10]), w('z3', [4, 10], [8, 8])],
    });
    expectCase(swapped, 1.0, false);
    // 分圧の上をオペアンプの出力(ベース)から取る
    const fromBase = variant({ dropWires: ['w1'], wires: [w('z1', [13, 9], [18, 8])] });
    expectCase(fromBase, 0.1412, false);
  });

  it('通らない: トランジスタを使わずオペアンプで直接動かすと焼ける', () => {
    const noTransistor = variant({ dropWires: ['w9'], wires: [w('z1', [11, 9], [18, 10])] });
    const ev = evaluateBoard(st, noTransistor);
    expect(ev.issues).toEqual([]);
    // 波形は合うが、焼けた素子があるので画面では不合格(ui/measure.ts)
    expect(ev.judge?.error).toBeCloseTo(0, 3);
    expect(ev.burned).not.toEqual([]);
  });

  it('通らない: ベースへ抵抗を挟む・VSET をベースに直接', () => {
    const free = withoutKit(st);
    const series: BoardState = variant({ dropWires: ['w9'], parts: [{ id: 'a1', type: 'resistor', x: 11, y: 9, rot: 0, value: 10000 }] });
    const ev = evaluateBoard(free, series);
    expect(ev.judge?.error).toBeCloseTo(0.2901, 2);
    expect(ev.judge?.passed).toBe(false);
    const vsetBase = variant({ drop: ['p1', 'p2', 'p3'], dropWires: ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9'], wires: [w('z1', [4, 10], [13, 9])] });
    expectCase(vsetBase, 0.6405, false);
  });
});
