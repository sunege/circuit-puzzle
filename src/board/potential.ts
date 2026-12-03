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

/** 色の目盛りの範囲 [V]。lo ≤ 0 ≤ hi。 */
export interface PotentialRange {
  lo: number;
  hi: number;
}

/** 全節点・全ステップの電圧の最小と最大(0 を含む)。1 回の測定で固定する。 */
export function potentialRange(sim: Pick<SimResult, 'voltages'>): PotentialRange {
  let lo = 0;
  let hi = 0;
  for (const series of sim.voltages) {
    for (let n = 0; n < series.length; n++) {
      const v = series[n];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  return { lo, hi };
}

/** 電圧 v を、lo = 0(青)〜 hi = 1(赤)の位置にする。幅が 1e-6 未満なら 0。 */
export function potentialFraction(v: number, range: PotentialRange): number {
  const span = range.hi - range.lo;
  if (!(span >= 1e-6)) return 0;
  return Math.min(1, Math.max(0, (v - range.lo) / span));
}
