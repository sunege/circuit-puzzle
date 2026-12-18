// 面 id 122〜127(ステージ 9・16・21・24・34・38)(T341): 想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.70-more-stages.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PartType, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import type { Evaluation } from './evaluate';
import { getStage } from './index';
import type { StageDef } from './types';
import { validateStage } from './validate';

/** "x y x y …" の折れ線を、1 本ずつの配線にする。 */
let seq = 0;
function poly(path: string): Wire[] {
  const pts = path.split(' ').map((s) => s.split(',').map(Number) as [number, number]);
  return pts.slice(1).map((b, i) => ({ id: `z${++seq}`, from: { x: pts[i][0], y: pts[i][1] }, to: { x: b[0], y: b[1] } }));
}

/** "x1 diode 5 10 90" / "x1 resistor 11 9 90 330"(id 種類 x y 回転 [値])。 */
function part(s: string): PlacedPart {
  const [id, type, x, y, rot, value] = s.split(' ');
  const p: PlacedPart = { id, type: type as PartType, x: Number(x), y: Number(y), rot: Number(rot) as PlacedPart['rot'] };
  if (value !== undefined) p.value = Number(value);
  return p;
}

interface Opt {
  drop?: string[]; // 外す部品の id
  dw?: string[]; // 外す配線("x1,y1 x2,y2")
  w?: string[]; // 足す配線(折れ線)
  add?: string[]; // 足す部品
  set?: Record<string, { value?: number; setting?: number }>; // 部品の値・つまみ
  only?: string[]; // あれば想定解の部品・配線を使わず、これだけ置く
  onlyW?: string[];
}

function variant(st: StageDef, o: Opt = {}): BoardState {
  if (o.only || o.onlyW) {
    return withFixedParts(st.fixedParts, { parts: (o.only ?? []).map(part), wires: (o.onlyW ?? []).flatMap(poly) }, st.fixedWires);
  }
  const ends = (w: Wire): string[] => [`${w.from.x},${w.from.y} ${w.to.x},${w.to.y}`, `${w.to.x},${w.to.y} ${w.from.x},${w.from.y}`];
  const parts = st.reference.parts
    .filter((p) => !(o.drop ?? []).includes(p.id))
    .map((p) => (o.set?.[p.id] ? { ...p, ...o.set[p.id] } : p));
  const wires = st.reference.wires.filter((w) => !ends(w).some((e) => (o.dw ?? []).includes(e)));
  return withFixedParts(
    st.fixedParts,
    { parts: [...parts, ...(o.add ?? []).map(part)], wires: [...wires, ...(o.w ?? []).flatMap(poly)] },
    st.fixedWires,
  );
}

function check(st: StageDef, o: Opt, error: number, ok: boolean): Evaluation {
  const ev = evaluateBoard(st, variant(st, o));
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.error).toBeCloseTo(error, 2);
  expect(ev.judge?.passed).toBe(ok);
  return ev;
}

/** 時刻 t の節点電圧 / 要素の電流。 */
function volt(st: StageDef, ev: Evaluation, at: string, t: number): number {
  const node = ev.pointNodes?.[at];
  if (node === undefined || !ev.sim) throw new Error(`${at} が読めません`);
  return ev.sim.voltages[node][Math.round(t / (st.dtS ?? 1e-3))];
}
function amp(st: StageDef, ev: Evaluation, id: string, t: number): number {
  const cur = ev.sim?.currents[id];
  if (!cur) throw new Error(`${id} の電流がありません`);
  return cur[Math.round(t / (st.dtS ?? 1e-3))];
}

/** 想定解の共通の確認: 検証を通り、誤差 0・警告なし・ショートなし・焼けず、空の盤は不合格。 */
function expectReference(st: StageDef): void {
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
  const ev = evaluateBoard(st, variant(st));
  expect(ev.issues).toEqual([]);
  expect(ev.sim?.warnings).toEqual([]);
  expect(ev.sim?.short).toBeNull();
  expect(ev.burned).toEqual([]);
  expect(ev.judge?.passed).toBe(true);
  expect(ev.judge?.error).toBeCloseTo(0, 3);
  const empty = evaluateBoard(st, withFixedParts(st.fixedParts, { parts: [], wires: [] }, st.fixedWires));
  expect(empty.judge?.passed).not.toBe(true);
}

describe('面 id 122(ステージ 9)階段の電灯', () => {
  const st = getStage(122);
  it('想定解', () => expectReference(st));
  it('OUT が 1 秒・2 秒・3 秒で 0 → 9 → 0 → 9 V', () => {
    const ev = evaluateBoard(st, variant(st));
    for (const [t, v] of [[0.5, 0], [1.5, 9], [2.5, 0], [3.5, 9]]) expect(volt(st, ev, '10,6', t)).toBeCloseTo(v, 1);
  });
  it('通らない組み方', () => {
    check(st, { dw: ['5,5 7,5', '5,7 7,7'], w: ['5,5 5,4 8,4 8,8 7,8 7,7', '5,7 5,9 6,9 6,6 7,6 7,5'] }, 1.0, false); // 2 本の線を入れかえ
    check(st, { dw: ['5,7 7,7'] }, 0.5, false); // 線 1 本だけ
    check(st, { w: ['3,6 3,3 10,3 10,6'] }, 0.7071, false); // 電池を OUT に直接
  });
});

describe('面 id 123(ステージ 16)電圧を 2 倍に', () => {
  const st = getStage(123);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p2', 'p3'], add: ['x1 diode 5 10 90', 'x2 diode 8 8 180'] }, 1.7801, false); // ダイオード 2 個とも逆
    check(st, { drop: ['p1'], w: ['3,8 5,8'] }, 0.3935, false); // 直列のコンデンサなし(配線)
  });
});

describe('面 id 124(ステージ 21)波を持ち上げる', () => {
  const st = getStage(124);
  it('想定解', () => expectReference(st));
  it('通らない: ダイオード逆', () => {
    check(st, { drop: ['p2'], add: ['x1 diode 7 10 90'] }, 0.7011, false);
  });
});

describe('面 id 125(ステージ 24)測ると丸くなる', () => {
  const st = getStage(125);
  it('想定解(つまみ 0.672)', () => expectReference(st));
  it('つまみ: 0.62〜0.71 が合格、外れると不合格(丸い → 平ら → とげ)', () => {
    for (const [s, e, ok] of [
      [0.3, 0.266, false], [0.5, 0.1477, false], [0.6, 0.0679, false],
      [0.62, 0.05, true], [0.64, 0.0314, true], [0.69, 0.0185, true], [0.71, 0.0398, true],
      [0.73, 0.0619, false], [1, 0.4498, false],
    ] as const) check(st, { set: { p2: { setting: s } } }, e, ok);
  });
  it('通らない: 抵抗を 47 kΩ に(つまみは想定解の 0.672 のまま。つまみ 0.9 なら 0.3020)', () => {
    check(st, { set: { p1: { value: 47000 } } }, 0.0919, false);
    check(st, { set: { p1: { value: 47000 }, p2: { setting: 0.9 } } }, 0.302, false);
  });
});

describe('面 id 126(ステージ 34)変わらない電流', () => {
  const st = getStage(126);
  it('想定解', () => expectReference(st));
  it('電流が 0.5 秒の前後で同じ(約 13.5 mA、差 1% 以内)', () => {
    const ev = evaluateBoard(st, variant(st));
    const before = Math.abs(amp(st, ev, 'a1', 0.4));
    const after = Math.abs(amp(st, ev, 'a1', 0.9));
    expect(before * 1000).toBeCloseTo(13.5, 0);
    expect(Math.abs(after - before) / before).toBeLessThan(0.01);
  });
  it('通らない組み方', () => {
    check(st, { only: ['x1 resistor 11 9 90 330'], onlyW: ['11,7 11,9', '11,11 11,12'] }, 0.3964, false); // X → 330 Ω → GND だけ
    check(st, { only: ['x1 resistor 11 9 90 1000'], onlyW: ['11,7 11,9', '11,11 11,12'] }, 0.4703, false); // X → 1 kΩ → GND だけ
    check(st, { drop: ['p2'], w: ['11,9 11,11'] }, 3.858, false); // エミッタの抵抗なし
    check(st, { drop: ['p4'], add: ['x1 resistor 6 8 90 330'] }, 0.0935, false); // 基準を 330 Ω に
  });
});

describe('面 id 127(ステージ 38)押すと少しだけ光る', () => {
  const st = getStage(127);
  it('想定解', () => expectReference(st));
  it('OUT が高い時間が 0.5 秒から約 0.7 秒', () => {
    const ev = evaluateBoard(st, variant(st));
    const dt = st.dtS ?? 1e-3;
    const out = ev.sim?.voltages[ev.pointNodes?.['11,7'] ?? 0] ?? new Float64Array();
    const high = (t: number): boolean => out[Math.round(t / dt)] > 4;
    expect(high(0.3)).toBe(false);
    expect(high(0.7)).toBe(true);
    expect(high(1.1)).toBe(true);
    expect(high(1.4)).toBe(false);
    let last = 0;
    for (let n = Math.round(0.5 / dt); n < out.length; n++) if (out[n] > 4) last = n * dt;
    expect(last - 0.5).toBeGreaterThan(0.6);
    expect(last - 0.5).toBeLessThan(0.8);
  });
  it('通らない: コンデンサの代わりに 10 kΩ(戻らない)・抵抗の代わりに 22 µF(揺れ続ける)', () => {
    check(st, { drop: ['p2'], add: ['x1 resistor 4 6 0 10000'] }, 0.6365, false);
    check(st, { drop: ['p3'], add: ['x1 capacitor 8 10 180 0.000022'] }, 0.6173, false);
  });
});
