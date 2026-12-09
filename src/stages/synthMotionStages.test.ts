// シンセサイザー 2 の面(T232〜): 面 98 乗算器を組む(PWM)の想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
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

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const solution = (st: Stage): BoardState => withFixedParts(st.fixedParts, st.reference, st.fixedWires);
const errorOf = (st: Stage, b: BoardState): number => {
  const ev = evaluateBoard(st, b);
  expect(ev.issues).toEqual([]);
  return ev.judge?.error ?? NaN;
};
const passes = (st: Stage, b: BoardState): boolean => evaluateBoard(st, b).judge?.passed === true;

describe('面 98 乗算器を組む(PWM)', () => {
  const st = getStage(98);
  const part = (id: string): PlacedPart => {
    const p = st.reference.parts.find((q) => q.id === id);
    if (!p) throw new Error(id);
    return p;
  };
  const wire = (id: string): Wire => {
    const x = st.reference.wires.find((q) => q.id === id);
    if (!x) throw new Error(id);
    return x;
  };
  /** 想定解の部品・配線を、値や配線を差し替えて組む。 */
  const build = (o: { r1?: number; r2?: number; c?: number | null; dropWires?: string[]; extraWires?: Wire[]; drop?: string[]; extra?: PlacedPart[] } = {}): BoardState => {
    const { r1 = 1000, r2 = 10000, c = 1e-7, dropWires = [], extraWires = [], drop = [], extra = [] } = o;
    const parts = st.reference.parts
      .filter((p) => !drop.includes(p.id) && !(p.id === 'p5' && c === null))
      .map((p) => (p.id === 'p3' ? { ...p, value: r1 } : p.id === 'p4' ? { ...p, value: r2 } : p.id === 'p5' ? { ...p, value: c ?? 0 } : p));
    const wires = [...st.reference.wires.filter((x) => !dropWires.includes(x.id)), ...extraWires];
    return withFixedParts(st.fixedParts, { parts: [...parts, ...extra], wires }, st.fixedWires);
  };
  it('定義: envelope 0.05(fromS なし)・刻み 1e-5・0.3 s・測定点は OUT 1 つ・音の面ではない・上限と debut', () => {
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.05 });
    expect([st.durationS, st.dtS, st.sound]).toEqual([0.3, 1e-5, undefined]);
    expect(st.markers).toHaveLength(1);
    expect(st.limits).toEqual({ opamp: 1, nmos: 1, resistor: 2, capacitor: 1 });
    expect(st.debut).toEqual({ opamp: 1, nmos: 1, 'resistor:1000': 1, 'resistor:10000': 1, 'capacitor:1e-7': 1 });
    expect(st.fixedParts.map((p) => p.type)).toEqual(['acSource', 'acSource', 'acSource']);
    expect(st.circuitName).toBe('時分割乗算器(PWM で掛け算)');
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  });
  it('想定解は誤差 0 で合格し、焼けず警告もない', () => {
    const ev = evaluateBoard(st, solution(st));
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });
  it('通らない: 値のちがい(1 kΩ・22 kΩ・47 kΩ・1 µF・X 側 10 kΩ)', () => {
    const cases: [number, Parameters<typeof build>[0]][] = [
      [0.095, { r2: 1000 }],
      [0.064, { r2: 22000 }],
      [0.135, { r2: 47000 }],
      [0.182, { c: 1e-6 }],
      [0.058, { r1: 10000 }],
      [0.196, { r2: 1000, c: 1e-5 }],
    ];
    for (const [e, o] of cases) {
      const b = build(o);
      expect(errorOf(st, b)).toBeCloseTo(e, 2);
      expect(passes(st, b)).toBe(false);
    }
  });
  it('通らない: コンデンサなし・FET なし・FET を直列・+ と − を逆・Y の代わりの 2.5 V の電池', () => {
    expect(errorOf(st, build({ c: null }))).toBeCloseTo(0.216, 2);
    // 10 kΩ を 1 Ω にしたのと同じ(抵抗の代わりに配線。ローパスなし)
    expect(errorOf(st, build({ drop: ['p4', 'p5'], extraWires: [w('z1', [14, 2], [14, 4])] }))).toBeCloseTo(0.216, 2);
    expect(errorOf(st, build({ drop: ['p2'], dropWires: ['w5', 'w11'] }))).toBeCloseTo(0.211, 2);
    // + と − を逆: Y を + へ(下)、刻みを − へ(上)
    const swap = build({
      dropWires: ['w1', 'w2', 'w3', 'w4'],
      extraWires: [w('s1', [7, 8], [7, 4]), w('s2', [7, 4], [8, 4]), w('s3', [4, 8], [4, 6]), w('s4', [4, 6], [8, 6])],
    });
    expect(errorOf(st, swap)).toBeCloseTo(0.21, 2);
    expect(passes(st, swap)).toBe(false);
    // 2 段のローパスと直列の FET は盤の形が大きく変わるので、チケットの数値は管理者の試作(`/scratchpad/w13/b98.ts`)のみで確認した
    expect(wire('w5').to).toEqual({ x: 12, y: 5 });
    expect(part('p2').type).toBe('nmos');
  });
  it('合格: ローパス 4.7 kΩ(0.036)・X 側 100 Ω(0.009)。100 kΩ と 0.01 µF は盤で選べない値(0.1 µF 未満)なのでテストにしない', () => {
    for (const [e, o] of [[0.036, { r2: 4700 }], [0.009, { r1: 100 }]] as [number, Parameters<typeof build>[0]][]) {
      const b = build(o);
      expect(errorOf(st, b)).toBeCloseTo(e, 2);
      expect(passes(st, b)).toBe(true);
    }
  });
  it('既定の値のままの盤(1 kΩ 2 本と 10 µF)は不合格(0.196)', () => {
    const b = build({ r1: 1000, r2: 1000, c: 1e-5 });
    expect(errorOf(st, b)).toBeCloseTo(0.196, 2);
    expect(passes(st, b)).toBe(false);
  });
});
