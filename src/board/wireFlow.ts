import { solveLinear } from '../sim/linalg';
import type { NodeId, SimResult } from '../sim/types';
import { isGateType } from './gates';
import { isLatchType } from './latches';
import { wireGridPoints } from './layout';
import { terminalPositions } from './model';
import type { BoardState, GridPoint, Marker, PlacedPart } from './model';

// 配線の区間ごとの電流(T65)。純粋な計算で、DOM には触れない。

export interface SegmentFlow {
  /** 区間をもつ配線の id。GND レールの区間は 'rail' */
  wireId: string;
  from: GridPoint;
  to: GridPoint;
  /** 電流 [A]。正なら from → to の向き */
  amps: number;
}

const key = (p: GridPoint): string => `${p.x},${p.y}`;

/** 時刻 t に最も近いステップの添字 */
export function sampleIndex(sim: Pick<SimResult, 'times'>, t: number): number {
  const times = sim.times;
  const last = times.length - 1;
  if (last <= 0) return 0;
  const dt = times[last] / last;
  if (!(dt > 0)) return 0;
  return Math.min(last, Math.max(0, Math.round(t / dt)));
}

/**
 * 部品の端子ごとに、配線の側から部品へ入る電流 [A]。並びは `terminalPositions(part)` と同じ。
 * シミュレータが記録した電流(`SimResult.currents`)から作る。記録がなければ 0。
 */
export function partTerminalCurrents(part: PlacedPart, sim: SimResult, n: number): number[] {
  const at = (id: string): number => sim.currents[id]?.[n] ?? 0;
  const id = part.id;
  const names = terminalPositions(part).map((t) => t.name);
  const into = (values: Record<string, number>): number[] => names.map((name) => values[name] ?? 0);
  switch (part.type) {
    case 'battery':
    case 'acSource': {
      // 記録の正は + から出る向き
      const i = at(id);
      return into({ pos: -i, neg: i });
    }
    case 'resistor':
    case 'speaker':
    case 'capacitor':
    case 'varcap':
    case 'inductor':
    case 'switch':
    case 'ammeter': {
      const i = at(id);
      return into({ a: i, b: -i });
    }
    case 'pot': {
      const aw = at(`${id}:aw`);
      const wb = at(`${id}:wb`);
      return into({ a: aw, b: -wb, w: wb - aw });
    }
    case 'spdt': {
      const ia = at(`${id}:a`);
      const ib = at(`${id}:b`);
      return into({ common: ia + ib, a: -ia, b: -ib });
    }
    case 'diode':
    case 'led':
    case 'zener': {
      const i = at(id);
      return into({ anode: i, cathode: -i });
    }
    case 'npn':
    case 'pnp': {
      // どちらも記録はコレクタ・ベースへ流れ込む向き(PNP では負)
      const ic = at(`${id}:c`);
      const ib = at(`${id}:b`);
      return into({ base: ib, collector: ic, emitter: -(ic + ib) });
    }
    case 'nmos':
    case 'pmos': {
      // 記録はドレインへ流れ込む向き(T101)。ゲートには流れない
      const id_ = at(`${id}:d`);
      return into({ gate: 0, drain: id_, source: -id_ });
    }
    case 'opamp':
      return into({ minus: 0, plus: 0, out: -at(`${id}:out`) });
    case 'gateAnd':
    case 'gateOr':
    case 'gateNot':
    case 'gateNand':
    case 'gateNor':
    case 'gateXor':
      return into({ a: 0, b: 0, y: -at(`${id}:out`) }); // T116。入力には流れない
    case 'srLatch':
    case 'dLatch':
    case 'dFlipFlop':
      return into({ q: -at(`${id}:q:out`), qb: -at(`${id}:qb:out`) }); // T382。入力には流れない
    case 'multiplier':
      return into({ x: 0, y: 0, out: -at(`${id}:out`) }); // T231。入力には流れない
    case 'delay':
      return into({ inp: 0, out: -at(`${id}:out`) }); // T247。入力には流れない
    case 'keyboard': {
      // T283。記録は端子から外へ流れ出す向き。共通(com)へはその和が戻る
      const io = at(`${id}:out`);
      const ig = at(`${id}:gate`);
      return into({ com: io + ig, out: -io, gate: -ig });
    }
    case 'tracer': {
      // T292。記録は + から外へ流れ出す向き。− からは GND へ同じ量が戻る(B の電流は記録しない)
      const ip = at(`${id}:i`);
      return into({ com: ip, plus: -ip, step: 0 });
    }
    case 'pen': {
      // T297。記録は X・Y から外へ流れ出す向き。− からは GND へその和が戻る
      const ix = at(`${id}:x`);
      const iy = at(`${id}:y`);
      return into({ com: ix + iy, x: -ix, y: -iy });
    }
    case 'transformer': {
      // 記録は p1・s1 へ流れ込む向き(T188)。p2・s2 からは同じ量が出る
      const ip = at(`${id}:p`);
      const is = at(`${id}:s`);
      return into({ p1: ip, p2: -ip, s1: is, s2: -is });
    }
  }
}

/** GND に対して電圧を出す端子と、そこから流れ出る電流の記録の名前。ラッチ(T382)は出力が 2 つある。 */
function groundedOutputs(part: PlacedPart): { terminal: string; current: string }[] {
  if (isLatchType(part.type)) return ['q', 'qb'].map((terminal) => ({ terminal, current: `${part.id}:${terminal}:out` }));
  if (isGateType(part.type)) return [{ terminal: 'y', current: `${part.id}:out` }];
  return part.type === 'opamp' || part.type === 'multiplier' || part.type === 'delay' ? [{ terminal: 'out', current: `${part.id}:out` }] : [];
}

/**
 * オペアンプ・論理ゲート(T116。出力の端子は y)・ラッチ(T382。q と qb)などの出力は GND に対して出る(3.3)。out へ流れ出た電流 `<id>:out` は、GND の側から同じ量が引き込まれる。
 * その分を、out の端子にいちばん近い GND マーカーの点(同じ近さなら先に出てきた方)から配線へ入る電流として返す
 * (`amps` が配線へ入る向き。= −`<id>:out`)。GND マーカーがなければ返さない。
 */
export function opampGroundReturns(
  board: BoardState,
  markers: readonly Marker[],
  sim: SimResult,
  n: number,
): { x: number; y: number; amps: number }[] {
  const grounds = markers.filter((m) => m.label === 'GND');
  const out: { x: number; y: number; amps: number }[] = [];
  if (grounds.length === 0) return out;
  for (const part of board.parts) {
    for (const { terminal, current } of groundedOutputs(part)) {
      const term = terminalPositions(part).find((t) => t.name === terminal);
      if (!term) continue;
      let best = grounds[0];
      let bestD = Infinity;
      for (const g of grounds) {
        const d = (g.x - term.x) ** 2 + (g.y - term.y) ** 2;
        if (d < bestD) {
          best = g;
          bestD = d;
        }
      }
      out.push({ x: best.x, y: best.y, amps: -(sim.currents[current]?.[n] ?? 0) });
    }
  }
  return out;
}

interface Segment {
  wireId: string;
  from: GridPoint;
  to: GridPoint;
}

/** 配線を、つながりが起きる点(両端と、端子・マーカー・他の配線の端点のある点)で区切った区間 + GND レールの区間 */
function splitSegments(board: BoardState, markers: readonly Marker[]): Segment[] {
  const attach = new Set<string>();
  for (const part of board.parts) for (const t of terminalPositions(part)) attach.add(key(t));
  for (const m of markers) attach.add(key(m));
  for (const w of board.wires) {
    attach.add(key(w.from));
    attach.add(key(w.to));
  }
  const out: Segment[] = [];
  for (const w of board.wires) {
    const points = wireGridPoints(w);
    let head = points[0];
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (i === points.length - 1 || attach.has(key(p))) {
        out.push({ wireId: w.id, from: head, to: p });
        head = p;
      }
    }
  }
  // GND レール: 隣り合うレールの格子点を結ぶ
  const rail = new Map<string, GridPoint>();
  for (const m of markers) if (m.rail) rail.set(key(m), { x: m.x, y: m.y });
  for (const p of rail.values()) {
    const next = rail.get(key({ x: p.x + 1, y: p.y }));
    if (next) out.push({ wireId: 'rail', from: p, to: next });
  }
  return out;
}

/**
 * 配線の区間ごとの電流(ステップ n)。
 * 区間をすべて 1 Ω の抵抗とみなした網に、端子から入る電流を流し込み、つながった成分ごとにラプラシアンを解く。
 * 回路につながらない配線(`pointNodes` にない点だけの成分)の区間は 0。
 */
export function wireFlows(
  board: BoardState,
  markers: readonly Marker[],
  sim: SimResult,
  pointNodes: Readonly<Record<string, NodeId>>,
  n: number,
): SegmentFlow[] {
  const segments = splitSegments(board, markers);

  // 点の番号と、その点から配線へ入る電流
  const index = new Map<string, number>();
  const indexOf = (p: GridPoint): number => {
    const k = key(p);
    let i = index.get(k);
    if (i === undefined) {
      i = index.size;
      index.set(k, i);
    }
    return i;
  };
  const edges = segments.map((s) => [indexOf(s.from), indexOf(s.to)] as const);
  const inject = new Float64Array(index.size);
  for (const part of board.parts) {
    const amps = partTerminalCurrents(part, sim, n);
    terminalPositions(part).forEach((t, i) => {
      const k = index.get(key(t));
      if (k !== undefined) inject[k] -= amps[i];
    });
  }

  for (const g of opampGroundReturns(board, markers, sim, n)) {
    const k = index.get(key(g));
    if (k !== undefined) inject[k] += g.amps;
  }

  // つながった成分(Union-Find)
  const parent = Array.from({ length: index.size }, (_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  for (const [a, b] of edges) parent[find(a)] = find(b);
  const members = new Map<number, number[]>();
  for (let i = 0; i < index.size; i++) {
    const r = find(i);
    const list = members.get(r);
    if (list) list.push(i);
    else members.set(r, [i]);
  }
  const keys = [...index.keys()];

  const phi = new Float64Array(index.size);
  for (const list of members.values()) {
    if (list.length < 2 || !list.some((i) => pointNodes[keys[i]] !== undefined)) continue;
    // 先頭の点を 0 に固定して、残りの点でラプラシアン L·φ = s を解く
    const local = new Map<number, number>();
    list.slice(1).forEach((p, i) => local.set(p, i));
    const m = list.length - 1;
    const L = Array.from({ length: m }, () => new Float64Array(m));
    const s = new Float64Array(m);
    for (const p of list.slice(1)) s[local.get(p) as number] = inject[p];
    for (const [a, b] of edges) {
      if (find(a) !== find(list[0])) continue;
      const la = local.get(a);
      const lb = local.get(b);
      if (la !== undefined) L[la][la] += 1;
      if (lb !== undefined) L[lb][lb] += 1;
      if (la !== undefined && lb !== undefined) {
        L[la][lb] -= 1;
        L[lb][la] -= 1;
      }
    }
    const x = solveLinear(L, s);
    for (const p of list.slice(1)) phi[p] = x[local.get(p) as number];
  }

  return segments.map((seg, i) => {
    const [a, b] = edges[i];
    const connected = members.get(find(a))?.some((p) => pointNodes[keys[p]] !== undefined) ?? false;
    return { wireId: seg.wireId, from: seg.from, to: seg.to, amps: connected ? phi[a] - phi[b] : 0 };
  });
}
