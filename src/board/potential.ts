import type { ElementSpec, Netlist, SimResult } from '../sim/types';

// 電位の色付け(T85)の計算。純粋で、DOM には触れない。

/** スイッチの状態を決めるときの時刻のゆるみ(3.2 の約束: 時刻 t + 1e-9 以下のイベントをすべて適用)。 */
const EVENT_EPS = 1e-9;

/** 時刻 t でスイッチが閉じているか(初期は開)。 */
function switchClosed(events: readonly { t: number; closed: boolean }[], t: number): boolean {
  let closed = false;
  for (const e of events) if (e.t <= t + EVENT_EPS) closed = e.closed;
  return closed;
}

/** 時刻 t で切替スイッチが倒れている側(初期は a)。 */
function spdtSide(events: readonly { t: number; to: 'a' | 'b' }[], t: number): 'a' | 'b' {
  let to: 'a' | 'b' = 'a';
  for (const e of events) if (e.t <= t + EVENT_EPS) to = e.to;
  return to;
}

/** その時刻につながる節点の組(辺)。素子ごとの約束は architecture.md 8.5 を参照。 */
function edgesOf(el: ElementSpec, t: number): [number, number][] {
  switch (el.kind) {
    case 'resistor':
    case 'capacitor':
    case 'inductor':
    case 'ammeter':
      return [[el.a, el.b]];
    case 'transformer':
      return [
        [el.p1, el.p2],
        [el.s1, el.s2],
      ]; // 一次と二次は電気的につながらない(T188)
    case 'diode':
    case 'led':
    case 'zener':
      return [[el.anode, el.cathode]];
    case 'battery':
    case 'acSource':
      return [[el.pos, el.neg]];
    case 'switch':
      return switchClosed(el.events, t) ? [[el.a, el.b]] : [];
    case 'spdt':
      return [[el.common, spdtSide(el.events, t) === 'a' ? el.a : el.b]];
    case 'npn':
    case 'pnp':
      return [
        [el.base, el.collector],
        [el.base, el.emitter],
      ];
    case 'nmos':
    case 'pmos':
      return [[el.drain, el.source]]; // ゲートには電流が流れないので辺にしない(T101)
    case 'opamp':
      return [[el.out, 0]]; // 出力は GND に対して出す。+ と − は辺にしない
    case 'multiplier':
      return [[el.out, 0]]; // 乗算器(T230)も同じ。X・Y は辺にしない
    case 'delay':
      return [[el.out, 0]]; // 遅延(T246)も同じ。入力は辺にしない
    case 'keyboard':
      return [
        [el.out, el.com],
        [el.gate, el.com],
      ]; // 鍵盤(T282)。音もゲートも共通(com)に対して出す
    case 'tracer':
      return [
        [el.plus, 0],
        [el.step, 0],
      ]; // カーブトレーサー(T291)。− は GND
    case 'pen':
      return [
        [el.x, 0],
        [el.y, 0],
      ]; // お絵かきペン(T296)。− は GND
    case 'gate':
      return [[el.out, 0]]; // 論理ゲート(T116)も同じ。入力は辺にしない
  }
}

/**
 * 時刻 t に、節点 0(GND)から素子をたどって届く節点は true(電位が決まる)。届かない節点は false(不定)。
 * 長さは netlist.nodeCount。
 */
export function definedNodes(netlist: Netlist, t: number): boolean[] {
  const parent = Array.from({ length: netlist.nodeCount }, (_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let c = x;
    while (parent[c] !== r) {
      const next = parent[c];
      parent[c] = r;
      c = next;
    }
    return r;
  };
  for (const el of netlist.elements) {
    for (const [a, b] of edgesOf(el, t)) {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    }
  }
  const ground = find(0);
  return parent.map((_, i) => find(i) === ground);
}

/** 色の目盛りの範囲 [V]。lo ≤ 0 ≤ hi。clamped は、一次側を除いて幅を決めた(一次側は端の色に張り付く)印。 */
export interface PotentialRange {
  lo: number;
  hi: number;
  clamped?: boolean;
}

/** トランスの一次側の節点(GND を通らず、トランスの辺を使わずに p1・p2 から素子でたどれる節点。GND は除く)。 */
function primaryNodes(netlist: Netlist): Set<number> {
  const adj = new Map<number, number[]>();
  const add = (a: number, b: number): void => {
    const list = adj.get(a);
    if (list) list.push(b);
    else adj.set(a, [b]);
  };
  for (const el of netlist.elements) {
    if (el.kind === 'transformer') continue;
    // スイッチは初期と最後の状態の両方でつながるものを一次側として数える
    for (const t of [0, Infinity]) {
      for (const [a, b] of edgesOf(el, t)) {
        if (a === 0 || b === 0) continue;
        add(a, b);
        add(b, a);
      }
    }
  }
  const seen = new Set<number>();
  const stack: number[] = [];
  for (const el of netlist.elements) {
    if (el.kind !== 'transformer') continue;
    for (const n of [el.p1, el.p2]) {
      if (n !== 0 && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
    }
  }
  while (stack.length > 0) {
    const n = stack.pop() as number;
    for (const m of adj.get(n) ?? []) {
      if (!seen.has(m)) {
        seen.add(m);
        stack.push(m);
      }
    }
  }
  return seen;
}

function rangeOf(sim: Pick<SimResult, 'voltages'>, skip: ReadonlySet<number>): PotentialRange {
  let lo = 0;
  let hi = 0;
  sim.voltages.forEach((series, n) => {
    if (skip.has(n)) return;
    for (let i = 0; i < series.length; i++) {
      const v = series[i];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  });
  return { lo, hi };
}

/**
 * 全節点・全ステップの電圧の最小と最大(0 を含む)。1 回の測定で固定する。
 * netlist にトランスがあれば一次側の節点を除いて決める(一次側は端の色に張り付く)。除いた幅が 1e-6 未満なら全節点で決める。
 */
export function potentialRange(sim: Pick<SimResult, 'voltages'>, netlist?: Netlist): PotentialRange {
  if (netlist && netlist.elements.some((e) => e.kind === 'transformer')) {
    const skip = primaryNodes(netlist);
    if (skip.size > 0) {
      const r = rangeOf(sim, skip);
      if (r.hi - r.lo >= 1e-6) return { ...r, clamped: true };
    }
  }
  return rangeOf(sim, new Set());
}

/** 電圧 v を、lo = 0(青)〜 hi = 1(赤)の位置にする。幅が 1e-6 未満なら 0。 */
export function potentialFraction(v: number, range: PotentialRange): number {
  const span = range.hi - range.lo;
  if (!(span >= 1e-6)) return 0;
  return Math.min(1, Math.max(0, (v - range.lo) / span));
}
