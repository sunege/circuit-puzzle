import type { ElementSpec, KeyEvent, Netlist, NodeId, SpdtEvent, SwitchEvent } from '../sim/types';
import { KEYBOARD_AMPLITUDE, KEY_HOLD_RATIO } from './keyboard';
import { DEFAULT_PEN_PARAMS } from './pen';
import { DEFAULT_TRACER_PARAMS } from './tracer';
import type { Probe } from '../sim/probe';
import { potResistances, varcapFarads } from './adjustable';
import { GATE_OPS } from './gates';
import { latchElements } from './latches';
import { SPEAKER_OHMS } from './speaker';
import { wireGridPoints } from './layout';
import { terminalPositions } from './model';
import type { BoardState, Marker, PlacedPart, StageProbe } from './model';

/**
 * スイッチ類のイベント(T70)。`ctx.switchEvents` がある(時刻が決まっている面)ときは全部品に同じものを付け、
 * ない(時刻を決められる面)ときは部品の timing から作る(start 1 は t = 0 の切り替えから始め、flips ごとに反転。timing がなければイベントなし)。
 * switch でも spdt でもない部品は空配列。
 */
export function partSwitchEvents(part: Pick<PlacedPart, 'type' | 'timing'>, ctx: Pick<NetlistContext, 'switchEvents'>): SwitchEvent[] | SpdtEvent[] {
  if (part.type === 'switch') {
    if (ctx.switchEvents) return ctx.switchEvents.switch ?? [];
    const t = part.timing;
    if (!t) return [];
    let closed = t.start === 1;
    const events: SwitchEvent[] = closed ? [{ t: 0, closed: true }] : [];
    for (const f of t.flips) {
      closed = !closed;
      events.push({ t: f, closed });
    }
    return events;
  }
  if (part.type === 'spdt') {
    if (ctx.switchEvents) return ctx.switchEvents.spdt ?? [];
    const t = part.timing;
    if (!t) return [];
    let to: 'a' | 'b' = t.start === 1 ? 'b' : 'a';
    const events: SpdtEvent[] = to === 'b' ? [{ t: 0, to: 'b' }] : [];
    for (const f of t.flips) {
      to = to === 'a' ? 'b' : 'a';
      events.push({ t: f, to });
    }
    return events;
  }
  return [];
}

/** 部品の壊れ方(T104)。partId は 2 端子の部品。value は mode が value のときだけ。 */
export interface FaultDef {
  partId: string;
  mode: 'open' | 'short' | 'value';
  value?: number;
  /** 新品に交換できる回数(T245)。1 以上 */
  maxRepairs: number;
}

/** 壊れた部品の代わりの抵抗の値 [Ω](T104)。 */
export const FAULT_OPEN_OHMS = 1e9;
export const FAULT_SHORT_OHMS = 1e-3;

/** 観測時間が分からないとき(`NetlistContext.durationS` がないとき)のトレーサーの掃く時間 [s] */
const TRACER_DEFAULT_DURATION_S = 2; // お絵かきペン(T297)も同じ

export interface NetlistContext {
  markers: Marker[];
  probes: StageProbe[];
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };
  /** 観測時間 [s]。鍵盤(T283)の「測定で押す音」を、この 60 % まで押した形にする。なければ押しっぱなし。カーブトレーサー(T292)の掃く時間にもなる(なければ 2 s) */
  durationS?: number;
  /** 今壊れている部品(交換していない故障。T104)。その部品を壊れた形で作る */
  fault?: FaultDef;
}

export interface NetlistResult {
  netlist: Netlist;
  markerNodes: Record<string, NodeId>;
  probes: Probe[];
  /** 格子点 `"x,y"` → 節点。端子・マーカー・配線の線分上の格子点のうち、回路(端子かマーカーのある成分)につながる点だけ。 */
  pointNodes: Record<string, NodeId>;
}

const key = (x: number, y: number): string => `${x},${y}`;

class UnionFind {
  private parent = new Map<string, string>();
  find(k: string): string {
    let root = this.parent.get(k);
    if (root === undefined) {
      this.parent.set(k, k);
      return k;
    }
    while (root !== this.parent.get(root)) root = this.parent.get(root) as string;
    // 経路圧縮
    let cur = k;
    while (cur !== root) {
      const next = this.parent.get(cur) as string;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }
  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

/** 部品の中だけの節点が要る要素(ラッチの集積回路。T382)。盤の節点を全部振ったあとで、inner(次の番号)を渡して作る。 */
type LateElements = (inner: () => NodeId) => ElementSpec[];

/** 部品をシミュレータの要素にする。ふつうは 1 つ。可変抵抗は a–w・w–b の抵抗 2 本(id は `<部品 id>:aw`・`<部品 id>:wb`)。 */
function toElements(part: PlacedPart, node: (name: string) => NodeId, ctx: NetlistContext): ElementSpec[] | LateElements {
  const id = part.id;
  const need = (v: number | undefined, what: string): number => {
    if (v === undefined) throw new Error(`boardToNetlist: ${id} に ${what} がありません`);
    return v;
  };
  switch (part.type) {
    case 'resistor':
      return [{ kind: 'resistor', id, a: node('a'), b: node('b'), ohms: need(part.value, 'value') }];
    case 'pot': {
      const { aw, wb } = potResistances(need(part.value, 'value'), need(part.setting, 'setting'));
      const w = node('w');
      return [
        { kind: 'resistor', id: `${id}:aw`, a: node('a'), b: w, ohms: aw },
        { kind: 'resistor', id: `${id}:wb`, a: w, b: node('b'), ohms: wb },
      ];
    }
    case 'varcap': {
      const farads = varcapFarads(need(part.value, 'value'), need(part.setting, 'setting'));
      return [{ kind: 'capacitor', id, a: node('a'), b: node('b'), farads }];
    }
    case 'battery':
      return [{ kind: 'battery', id, pos: node('pos'), neg: node('neg'), volts: need(part.value, 'value') }];
    case 'capacitor':
      return [{ kind: 'capacitor', id, a: node('a'), b: node('b'), farads: need(part.value, 'value') }];
    case 'inductor':
      return [{ kind: 'inductor', id, a: node('a'), b: node('b'), henries: need(part.value, 'value') }];
    case 'acSource': {
      const p = part.params;
      if (!p) throw new Error(`boardToNetlist: ${id} に params がありません`);
      return [{ ...p, kind: 'acSource', id, pos: node('pos'), neg: node('neg') }];
    }
    case 'keyboard': {
      const p = part.params;
      if (!p) throw new Error(`boardToNetlist: ${id} に params がありません`);
      const wave = p.wave === 'square' || p.wave === 'triangle' || p.wave === 'saw' || p.wave === 'sine' ? p.wave : 'saw';
      const notes: KeyEvent[] = [{ t: 0, hz: p.hz }];
      if (ctx.durationS !== undefined) notes.push({ t: KEY_HOLD_RATIO * ctx.durationS, hz: null });
      return [{ kind: 'keyboard', id, out: node('out'), gate: node('gate'), com: node('com'), wave, amplitude: KEYBOARD_AMPLITUDE, hz: p.hz, notes }];
    }
    case 'tracer': {
      const p = part.tracer ?? DEFAULT_TRACER_PARAMS;
      return [{ kind: 'tracer', id, plus: node('plus'), step: node('step'), mode: p.mode, ohms: p.ohms, durationS: ctx.durationS ?? TRACER_DEFAULT_DURATION_S }];
    }
    case 'pen': {
      const p = part.pen ?? DEFAULT_PEN_PARAMS;
      return [{ kind: 'pen', id, x: node('x'), y: node('y'), points: p.points, loops: p.loops, durationS: ctx.durationS ?? TRACER_DEFAULT_DURATION_S }];
    }
    case 'switch':
      return [{ kind: 'switch', id, a: node('a'), b: node('b'), events: partSwitchEvents(part, ctx) as SwitchEvent[] }];
    case 'spdt':
      return [
        {
          kind: 'spdt',
          id,
          common: node('common'),
          a: node('a'),
          b: node('b'),
          events: partSwitchEvents(part, ctx) as SpdtEvent[],
        },
      ];
    case 'diode':
      return [{ kind: 'diode', id, anode: node('anode'), cathode: node('cathode') }];
    case 'led':
      return [{ kind: 'led', id, anode: node('anode'), cathode: node('cathode') }];
    case 'zener':
      return [{ kind: 'zener', id, anode: node('anode'), cathode: node('cathode'), vz: need(part.value, 'value') }];
    case 'npn':
    case 'pnp':
      return [{ kind: part.type, id, base: node('base'), collector: node('collector'), emitter: node('emitter') }];
    case 'nmos':
    case 'pmos':
      return [{ kind: part.type, id, gate: node('gate'), drain: node('drain'), source: node('source') }];
    case 'opamp':
      return [{ kind: 'opamp', id, plus: node('plus'), minus: node('minus'), out: node('out') }];
    case 'gateNot':
      return [{ kind: 'gate', id, op: 'not', inputs: [node('a')], out: node('y') }];
    case 'gateAnd':
    case 'gateOr':
    case 'gateNand':
    case 'gateNor':
    case 'gateXor':
      return [{ kind: 'gate', id, op: GATE_OPS[part.type], inputs: [node('a'), node('b')], out: node('y') }];
    case 'srLatch':
    case 'dLatch':
    case 'dFlipFlop': {
      const type = part.type;
      const pins = new Map(terminalPositions(part).map((t) => [t.name, node(t.name)]));
      return (inner) => latchElements(type, id, (name) => pins.get(name) as NodeId, inner);
    }
    case 'multiplier':
      return [{ kind: 'multiplier', id, x: node('x'), y: node('y'), out: node('out') }];
    case 'delay':
      return [{ kind: 'delay', id, inp: node('inp'), out: node('out'), seconds: need(part.value, 'value') }];
    case 'transformer':
      return [
        { kind: 'transformer', id, p1: node('p1'), p2: node('p2'), s1: node('s1'), s2: node('s2'), ratio: need(part.value, 'value') },
      ];
    case 'speaker':
      return [{ kind: 'resistor', id, a: node('a'), b: node('b'), ohms: SPEAKER_OHMS }];
    case 'ammeter':
      return [{ kind: 'ammeter', id, a: node('a'), b: node('b') }];
  }
}

/**
 * 壊れた部品(T104): open・short は同じ 2 端子の間の抵抗(1 GΩ・1 mΩ)、value は値を変えた同じ部品。
 * id は部品の id のまま(電流の記録の向きは、1 つ目の端子から 2 つ目の端子へ。抵抗・ダイオードなどと同じ)。
 */
function faultElements(part: PlacedPart, fault: FaultDef, node: (name: string) => NodeId, ctx: NetlistContext): ElementSpec[] | LateElements {
  if (fault.mode === 'value') return toElements({ ...part, value: fault.value }, node, ctx);
  const [t1, t2] = terminalPositions(part);
  if (!t1 || !t2) throw new Error(`boardToNetlist: 故障の部品 ${part.id} に端子が 2 つありません`);
  const ohms = fault.mode === 'open' ? FAULT_OPEN_OHMS : FAULT_SHORT_OHMS;
  return [{ kind: 'resistor', id: part.id, a: node(t1.name), b: node(t2.name), ohms }];
}

/** 盤面(固定部品込み)をシミュレータ用ネットリストに変換する。GND マーカーの点が節点 0。 */
export function boardToNetlist(board: BoardState, ctx: NetlistContext): NetlistResult {
  const uf = new UnionFind();
  const gnds = ctx.markers.filter((m) => m.label === 'GND');
  if (gnds.length === 0) throw new Error('boardToNetlist: GND マーカーがありません');

  // 配線は、線分上のすべての格子点で、その点にある端子・マーカー・他の配線の端点とつながる。
  // どちらにとっても途中の点で交わるだけの 2 本はつながらない(その点は誰の端点でもないので節点にならない)。
  const attach = new Set<string>();
  for (const part of board.parts) for (const t of terminalPositions(part)) attach.add(key(t.x, t.y));
  for (const m of ctx.markers) attach.add(key(m.x, m.y));
  for (const w of board.wires) {
    attach.add(key(w.from.x, w.from.y));
    attach.add(key(w.to.x, w.to.y));
  }
  for (const w of board.wires) {
    const head = key(w.from.x, w.from.y);
    uf.union(head, key(w.to.x, w.to.y));
    for (const p of wireGridPoints(w)) {
      const k = key(p.x, p.y);
      if (attach.has(k)) uf.union(head, k);
    }
  }
  for (let i = 1; i < gnds.length; i++) uf.union(key(gnds[0].x, gnds[0].y), key(gnds[i].x, gnds[i].y));
  // カーブトレーサー(T292)・お絵かきペン(T297)の − の端子は部品の中で GND につながる(GND マーカーと同じ節点)
  for (const part of board.parts) {
    const com = part.type === 'tracer' || part.type === 'pen' ? terminalPositions(part).find((t) => t.name === 'com') : undefined;
    if (com) uf.union(key(gnds[0].x, gnds[0].y), key(com.x, com.y));
  }

  // 節点番号: GND の成分が 0。端子かマーカーを含む成分だけに、出てきた順で 1 から振る。
  const nodeOf = new Map<string, NodeId>();
  nodeOf.set(uf.find(key(gnds[0].x, gnds[0].y)), 0);
  let next = 1;
  const assign = (x: number, y: number): NodeId => {
    const root = uf.find(key(x, y));
    let n = nodeOf.get(root);
    if (n === undefined) {
      n = next++;
      nodeOf.set(root, n);
    }
    return n;
  };

  const built = board.parts.map((part) => {
    const terms = terminalPositions(part);
    const node = (name: string): NodeId => {
      const t = terms.find((q) => q.name === name);
      if (!t) throw new Error(`boardToNetlist: ${part.type} に端子 ${name} がありません`);
      return assign(t.x, t.y);
    };
    return ctx.fault?.partId === part.id ? faultElements(part, ctx.fault, node, ctx) : toElements(part, node, ctx);
  });

  const markerNodes: Record<string, NodeId> = {};
  for (const m of ctx.markers) markerNodes[m.label] = assign(m.x, m.y);

  // 盤の節点はここまで。ラッチの中だけの節点は、その後ろの番号を使う
  const inner = (): NodeId => next++;
  const elements = built.flatMap((b) => (typeof b === 'function' ? b(inner) : b));

  const probes: Probe[] = ctx.probes.map((p) => {
    if (p.kind === 'voltage') {
      const node = markerNodes[p.marker];
      if (node === undefined) throw new Error(`boardToNetlist: マーカー ${p.marker} がありません`);
      return { kind: 'voltage', node };
    }
    return { kind: 'current', elementId: p.fixedPartId };
  });

  // 格子点 → 節点。新しい節点は作らない(端子もマーカーもない孤立した配線の点は対象外)。
  // 2 本の配線が途中で交わるだけの点は、どちらの節点にも属すとは言えないので除く。
  const pointNodes: Record<string, NodeId> = {};
  const ambiguous = new Set<string>();
  const note = (k: string, node: NodeId | undefined): void => {
    if (node === undefined || ambiguous.has(k)) return;
    if (pointNodes[k] !== undefined && pointNodes[k] !== node) {
      delete pointNodes[k];
      ambiguous.add(k);
      return;
    }
    pointNodes[k] = node;
  };
  const nodeAt = (k: string): NodeId | undefined => nodeOf.get(uf.find(k));
  for (const part of board.parts) for (const t of terminalPositions(part)) note(key(t.x, t.y), nodeAt(key(t.x, t.y)));
  for (const m of ctx.markers) note(key(m.x, m.y), nodeAt(key(m.x, m.y)));
  for (const w of board.wires) {
    const node = nodeAt(key(w.from.x, w.from.y));
    for (const p of wireGridPoints(w)) {
      const k = key(p.x, p.y);
      // 端子・マーカー・端点の点は自分の成分、途中の点はこの配線の成分
      note(k, attach.has(k) ? nodeAt(k) : node);
    }
  }

  return { netlist: { nodeCount: next, elements }, markerNodes, probes, pointNodes };
}
