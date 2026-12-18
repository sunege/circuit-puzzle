// 面 id 128〜133(T342)のテスト用の補助: 想定解を変えた盤を組む・評価する・波形を読む。
import { expect } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PartType, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import type { Evaluation } from './evaluate';
import type { StageDef } from './types';
import { validateStage } from './validate';

/** "x y x y …" の折れ線を、1 本ずつの配線にする。 */
let seq = 0;
export function poly(path: string): Wire[] {
  const pts = path.split(' ').map((s) => s.split(',').map(Number) as [number, number]);
  return pts.slice(1).map((b, i) => ({ id: `z${++seq}`, from: { x: pts[i][0], y: pts[i][1] }, to: { x: b[0], y: b[1] } }));
}

/** "x1 resistor 8 10 90 10000"(id 種類 x y 回転 [値])。 */
export function part(s: string): PlacedPart {
  const [id, type, x, y, rot, value] = s.split(' ');
  const p: PlacedPart = { id, type: type as PartType, x: Number(x), y: Number(y), rot: Number(rot) as PlacedPart['rot'] };
  if (value !== undefined) p.value = Number(value);
  return p;
}

export interface Opt {
  drop?: string[]; // 外す部品の id
  dw?: string[]; // 外す配線("x1,y1 x2,y2")
  w?: string[]; // 足す配線(折れ線)
  add?: string[]; // 足す部品
  set?: Record<string, { value?: number; setting?: number }>; // 部品の値・つまみ
  only?: string[]; // あれば想定解の部品・配線を使わず、これだけ置く
  onlyW?: string[];
}

export function variant(st: StageDef, o: Opt = {}): BoardState {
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

/** 組み方を評価し、誤差(小数 2 桁)と合否を確かめる。issues があれば失敗。warnings の件数も返す。 */
export function check(st: StageDef, o: Opt, error: number, ok: boolean): Evaluation {
  const ev = evaluateBoard(st, variant(st, o));
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.error).toBeCloseTo(error, 2);
  expect(ev.judge?.passed).toBe(ok);
  return ev;
}

/** 組み方の誤差だけ読む(範囲で確かめるとき)。 */
export function errorOf(st: StageDef, o: Opt): number {
  const ev = evaluateBoard(st, variant(st, o));
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
  return ev.judge?.error ?? NaN;
}

/** 点 at(盤の座標 "x,y")の節点電圧の時系列。 */
export function wave(ev: Evaluation, at: string): Float64Array {
  const node = ev.pointNodes?.[at];
  if (node === undefined || !ev.sim) throw new Error(`${at} が読めません`);
  return ev.sim.voltages[node];
}

/** 区間 [t0, t1] の最大・最小。 */
export function range(st: StageDef, v: ArrayLike<number>, t0: number, t1: number): { max: number; min: number } {
  const dt = st.dtS ?? 1e-3;
  let max = -Infinity;
  let min = Infinity;
  for (let n = Math.round(t0 / dt); n <= Math.round(t1 / dt) && n < v.length; n++) {
    max = Math.max(max, v[n]);
    min = Math.min(min, v[n]);
  }
  return { max, min };
}

/** 区間 [t0, t1] で level を下から上へ越えた時刻(s)。 */
export function risingCrossings(st: StageDef, v: ArrayLike<number>, level: number, t0: number, t1: number): number[] {
  const dt = st.dtS ?? 1e-3;
  const out: number[] = [];
  for (let n = Math.max(1, Math.round(t0 / dt)); n <= Math.round(t1 / dt) && n < v.length; n++) {
    if (v[n - 1] < level && v[n] >= level) out.push(n * dt);
  }
  return out;
}

/** 想定解の共通の確認: 検証を通り、誤差 0・警告なし・ショートなし・焼けず、空の盤は不合格。 */
export function expectReference(st: StageDef): void {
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
