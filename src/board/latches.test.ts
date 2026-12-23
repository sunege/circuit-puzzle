// T382: ラッチの集積回路(SR ラッチ・D ラッチ・D フリップフロップ)。
import { describe, expect, it } from 'vitest';
import { applyClear, createInitialSave, debutStageOf, isInStock, labUnlockedTypes } from '../game/progress';
import { simulate } from '../sim/transient';
import type { ElementSpec, SimResult } from '../sim/types';
import { CATALOG, FAMILY_MEMBER_LABELS, PART_FAMILIES, PART_FAMILY_LABELS, familyOf } from './catalog';
import { GATE_RING_WARNING, gateRingWarning } from './gates';
import { isLatchType, latchElements } from './latches';
import type { LatchPartType } from './latches';
import { openTerminals } from './layout';
import { setPartType, terminalPositions, validateBoard } from './model';
import type { BoardState, Marker, PlacedPart, Wire } from './model';
import { boardToNetlist } from './netlist';
import { opampGroundReturns, partTerminalCurrents, wireFlows } from './wireFlow';

const LATCHES: readonly LatchPartType[] = ['srLatch', 'dLatch', 'dFlipFlop'];

/** ふだん idle(0/1)で、[from, to] の間だけ逆になる入力(5 V の節点 9 と GND を切り替える) */
const pulses = (id: string, node: number, idle: 0 | 1, spans: [number, number][]): ElementSpec => {
  const [rest, act] = idle === 1 ? [9, 0] : [0, 9];
  return { kind: 'spdt', id, common: node, a: rest, b: act, events: spans.flatMap(([t0, t1]) => [{ t: t0, to: 'b' as const }, { t: t1, to: 'a' as const }]) };
};
const bit = (r: SimResult, node: number, t: number): number => {
  const n = Math.round((t / r.times[r.times.length - 1]) * (r.times.length - 1));
  const v = r.voltages[node][n];
  expect(Math.min(Math.abs(v), Math.abs(v - 5))).toBeLessThan(0.05);
  return v > 2.5 ? 1 : 0;
};
/** 使わない番号の節点が浮かないように GND へ落とす */
const UNUSED = [5, 6, 7, 8].map((n): ElementSpec => ({ kind: 'resistor', id: `h${n}`, a: n, b: 0, ohms: 1000 }));
/** 入力 2 本が節点 1・2、Q = 3、Q̄ = 4。中の節点は 10 から */
function run(type: LatchPartType, a: ElementSpec, b: ElementSpec, duration: number): (t: number) => [number, number] {
  let next = 10;
  const names = CATALOG[type].terminals.map((t) => t.name);
  const el = latchElements(type, 'L', (name) => names.indexOf(name) + 1, () => next++);
  const elements: ElementSpec[] = [{ kind: 'battery', id: 'V', pos: 9, neg: 0, volts: 5 }, a, b, ...el, ...UNUSED];
  const r = simulate({ nodeCount: next, elements }, { duration });
  expect(r.warnings).toEqual([]);
  return (t) => [bit(r, 3, t), bit(r, 4, t)];
}

describe('ラッチの真理値表と「覚える」動き', () => {
  it('SR: S̄・R̄ が 1・1 のまま電源が入ると 0。S̄ = 0 で 1、R̄ = 0 で 0 を覚え、1・1 で変わらない。両方 0 は両方 1', () => {
    const q = run('srLatch', pulses('S', 1, 1, [[0.1, 0.2], [0.7, 0.8]]), pulses('R', 2, 1, [[0.4, 0.5], [0.7, 0.75]]), 1);
    expect(q(0.05)).toEqual([0, 1]);
    expect(q(0.15)).toEqual([1, 0]);
    expect(q(0.3)).toEqual([1, 0]); // 覚えている
    expect(q(0.45)).toEqual([0, 1]);
    expect(q(0.6)).toEqual([0, 1]); // 覚えている
    expect(q(0.72)).toEqual([1, 1]);
    expect(q(0.78)).toEqual([1, 0]); // S̄ が後まで 0
    expect(q(0.9)).toEqual([1, 0]);
  });

  it('D ラッチ: G = 1 の間は D を通し、0 の間は覚える', () => {
    const q = run('dLatch', pulses('D', 1, 0, [[0.1, 0.2], [0.3, 0.5], [0.8, 0.95]]), pulses('G', 2, 1, [[0.4, 0.6], [0.7, 0.9]]), 1);
    expect(q(0.05)).toEqual([0, 1]);
    expect(q(0.15)).toEqual([1, 0]);
    expect(q(0.25)).toEqual([0, 1]);
    expect(q(0.45)).toEqual([1, 0]);
    expect(q(0.55)).toEqual([1, 0]); // D は 0 に変わったが覚えている
    expect(q(0.65)).toEqual([0, 1]); // G が 1 に戻って D = 0 を通す
    expect(q(0.85)).toEqual([0, 1]); // D は 1 に変わったが覚えている
    expect(q(0.92)).toEqual([1, 0]);
  });

  it('D-FF: CK が 1 → 0 の瞬間の D だけを覚える(CK が 1・0 の間、0 → 1 の瞬間の D は効かない)', () => {
    // CK は 0.2〜0.4・0.6〜0.8 が 1。D は 0.25〜0.3(CK = 1 の間だけ)、0.35〜0.45(下がる瞬間)、0.55〜0.65(上がる瞬間)が 1
    const q = run('dFlipFlop', pulses('D', 1, 0, [[0.25, 0.3], [0.35, 0.45], [0.55, 0.65]]), pulses('C', 2, 0, [[0.2, 0.4], [0.6, 0.8]]), 1);
    expect(q(0.1)).toEqual([0, 1]);
    expect(q(0.27)).toEqual([0, 1]);
    expect(q(0.38)).toEqual([0, 1]);
    expect(q(0.42)).toEqual([1, 0]);
    expect(q(0.5)).toEqual([1, 0]); // D が 0 に戻っても覚えている
    expect(q(0.7)).toEqual([1, 0]); // CK が上がっただけでは変わらない
    expect(q(0.85)).toEqual([0, 1]); // 下がる瞬間の D = 0
  });
});

const wire = (id: string, ...pts: [number, number][]): Wire[] =>
  pts.slice(1).map((p, i) => ({ id: `${id}${i}`, from: { x: pts[i][0], y: pts[i][1] }, to: { x: p[0], y: p[1] } }));

/** D-FF 3 個のカウンタ。Q̄ を D に戻し、Q を次の CK へ。1 段目の Q に 1 kΩ の負荷。order は D-FF を並べる順 */
function counter(order: readonly number[], hz: number, sourceFirst: boolean): { board: BoardState; markers: Marker[] } {
  const y = 5;
  const xs = [3, 11, 19];
  const ffs: PlacedPart[] = xs.map((x, k) => ({ id: `F${k}`, type: 'dFlipFlop', x, y, rot: 0 }));
  const source: PlacedPart = { id: 'CK', type: 'acSource', x: 0, y: y + 1, rot: 90, params: { amplitude: 2.5, offset: 2.5, hz, wave: 'square' } };
  const load: PlacedPart = { id: 'R', type: 'resistor', x: 8, y: y - 1, rot: 270, value: 1000 };
  const sorted = order.map((k) => ffs[k]);
  const wires = xs.flatMap((x, k) => [
    ...wire(`d${k}`, [x + 3, y + 1], [x + 3, y + 3], [x - 1, y + 3], [x - 1, y - 1], [x, y - 1]),
    ...(k < 2 ? wire(`c${k}`, [x + 3, y - 1], [x + 5, y - 1], [x + 5, y + 1], [x + 8, y + 1]) : []),
  ]);
  return {
    board: { parts: sourceFirst ? [source, ...sorted, load] : [...sorted, load, source], wires: [...wires, ...wire('ck', [0, y + 1], [3, y + 1])] },
    markers: [
      { x: 0, y: y + 3, label: 'GND' },
      { x: 8, y: y - 3, label: 'GND' },
      ...xs.map((x, k) => ({ x: x + 3, y: y - 1, label: `Q${k}` })),
    ],
  };
}

describe('D-FF 3 個のカウンタ', () => {
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  it.each(orders.flatMap((o) => [true, false].map((first) => [o.join(''), first, o] as const)))('部品の順 %s(信号源が先頭: %s)で 000 → 111 → 000', (_name, first, order) => {
    const hz = 5;
    const { board, markers } = counter(order, hz, first);
    const net = boardToNetlist(board, { markers, probes: [] });
    const r = simulate(net.netlist, { duration: 2 });
    expect(r.warnings).toEqual([]);
    // 立ち下がりは 0.1・0.3・… 秒。k 回目のあとの値
    const count = (k: number): number => [0, 1, 2].reduce((sum, i) => sum + (bit(r, net.markerNodes[`Q${i}`], (k + 0.25) / hz) << i), 0);
    expect(Array.from({ length: 10 }, (_, k) => count(k))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0, 1]);
  });

  it('各点の電流の出入りが釣り合い、Q から負荷へ流れた分は GND から引き込まれる', () => {
    const { board, markers } = counter([0, 1, 2], 5, true);
    const net = boardToNetlist(board, { markers, probes: [] });
    const sim = simulate(net.netlist, { duration: 2 });
    const n = Math.round((0.25 / 2) * (sim.times.length - 1)); // 1 回目の立ち下がりのあと。Q0 = 1
    const sums = new Map<number, number>();
    const add = (x: number, y: number, amps: number): void => {
      const node = net.pointNodes[`${x},${y}`];
      sums.set(node, (sums.get(node) ?? 0) + amps);
    };
    for (const part of board.parts) {
      const amps = partTerminalCurrents(part, sim, n);
      terminalPositions(part).forEach((t, i) => add(t.x, t.y, amps[i]));
    }
    const returns = opampGroundReturns(board, markers, sim, n);
    expect(returns).toHaveLength(6); // 出力 2 つ × 3 個
    for (const g of returns) add(g.x, g.y, -g.amps);
    for (const [node, sum] of sums) expect(Math.abs(sum), `節点 ${node}`).toBeLessThan(1e-7);

    const names = CATALOG.dFlipFlop.terminals.map((t) => t.name);
    const ff = board.parts.find((p) => p.id === 'F0')!;
    const amps = partTerminalCurrents(ff, sim, n);
    expect(amps[names.indexOf('q')]).toBeCloseTo(-5 / 1010, 5); // 出力抵抗 10 Ω + 1 kΩ
    expect(amps[names.indexOf('d')]).toBe(0);
    expect(amps[names.indexOf('ck')]).toBe(0);
    const flows = wireFlows(board, markers, sim, net.pointNodes, n);
    expect(flows.find((f) => f.wireId === 'c00')?.amps).toBeCloseTo(5 / 1010, 5);
  });
});

describe('ラッチがたくさんある盤', () => {
  /** D-FF を m 個つないだカウンタ(節点 1 = CK、Q は 2・4・…) */
  const chain = (m: number): { elements: ElementSpec[]; nodeCount: number } => {
    let next = 2 + 2 * m;
    const node = (k: number) => (name: string): number => (name === 'ck' ? (k === 0 ? 1 : 2 * k) : name === 'q' ? 2 + 2 * k : 3 + 2 * k);
    const ffs = Array.from({ length: m }, (_, k) => latchElements('dFlipFlop', `F${k}`, node(k), () => next++)).flat();
    const ck: ElementSpec = { kind: 'acSource', id: 'CK', pos: 1, neg: 0, amplitude: 2.5, offset: 2.5, hz: 1, wave: 'square' };
    return { elements: [ck, ...ffs], nodeCount: next };
  };

  it.each([8, 16])('D-FF %i 個でも「決まらない」の警告は出ず、正しく数える', (m) => {
    const { elements, nodeCount } = chain(m);
    const r = simulate({ nodeCount, elements }, { duration: 20, dt: 0.05 });
    expect(r.warnings).toEqual([]);
    const count = (t: number): number => Array.from({ length: m }, (_, k) => bit(r, 2 + 2 * k, t) << k).reduce((a, b) => a + b, 0);
    for (const k of [0, 1, 7, 8, 15, 16, 19]) expect(count(k + 0.25)).toBe(k);
  });

  it('本当に決まらない輪(NOT 3 個)が混ざっていれば、警告は出る', () => {
    const { elements, nodeCount: n } = chain(8);
    const not = (id: string, a: number, out: number): ElementSpec => ({ kind: 'gate', id, op: 'not', inputs: [a], out });
    const r = simulate({ nodeCount: n + 3, elements: [...elements, not('a', n, n + 1), not('b', n + 1, n + 2), not('c', n + 2, n)] }, { duration: 1, dt: 0.05 });
    expect(r.warnings.filter((w) => w.startsWith('devices did not converge'))).toHaveLength(1);
  });
});

const ctx = { markers: [{ x: 0, y: 0, label: 'GND' }], probes: [] };
const one = (type: LatchPartType): BoardState => ({ parts: [{ id: 'L', type, x: 3, y: 5, rot: 0 }], wires: [] });

describe('部品としてのラッチ', () => {
  it('まとまり: 名前・短い名前・同じ端子の位置と本体', () => {
    expect(PART_FAMILIES.latch).toEqual(LATCHES);
    expect(PART_FAMILY_LABELS.latch).toBe('ラッチ');
    expect(LATCHES.map((t) => FAMILY_MEMBER_LABELS[t])).toEqual(['SR', 'D', 'D-FF']);
    expect(LATCHES.map((t) => CATALOG[t].terminals.map((q) => q.name))).toEqual([['sb', 'rb', 'q', 'qb'], ['d', 'g', 'q', 'qb'], ['d', 'ck', 'q', 'qb']]);
    const shape = (t: LatchPartType): unknown => [CATALOG[t].terminals.map((q) => [q.dx, q.dy]), CATALOG[t].body];
    for (const t of LATCHES) {
      expect(familyOf(t)).toBe('latch');
      expect(isLatchType(t)).toBe(true);
      expect(shape(t)).toEqual(shape('srLatch'));
    }
    expect(isLatchType('gateNand')).toBe(false);
    expect(setPartType(one('srLatch'), 'L', 'dFlipFlop').parts[0].type).toBe('dFlipFlop');
    expect(setPartType(one('srLatch'), 'L', 'gateNand').parts[0].type).toBe('srLatch');
  });

  it('まとまりの上限は仲間の合計で数える', () => {
    const parts = LATCHES.map((type, i): PlacedPart => ({ id: `L${i}`, type, x: 1 + i * 5, y: 5, rot: 0 }));
    const limits = Object.fromEntries(LATCHES.map((t) => [t, 3]));
    const issues = (max: number): string[] => validateBoard({ parts, wires: [] }, { cols: 24, rows: 12, limits, familyLimits: { latch: max } });
    expect(issues(2).join()).toContain('ラッチは 2 個までです(いま 3 個)');
    expect(issues(3)).toEqual([]);
  });

  it('中だけの節点は、盤とマーカーの節点の後ろの番号', () => {
    const board: BoardState = { parts: [{ id: 'L', type: 'dFlipFlop', x: 3, y: 5, rot: 0 }, { id: 'R', type: 'resistor', x: 10, y: 5, rot: 0, value: 1000 }], wires: [] };
    const net = boardToNetlist(board, { markers: [...ctx.markers, { x: 9, y: 9, label: 'OUT' }], probes: [] });
    const known = [0, ...Object.values(net.pointNodes)];
    const top = Math.max(...known);
    expect(new Set(known).size).toBe(top + 1); // 盤の節点は 0 から切れ目なく
    expect(net.markerNodes.OUT).toBeLessThanOrEqual(top);
    expect(net.netlist.nodeCount).toBe(top + 1 + 7); // CK の逆・前の段の Q と Q̄・S̄ と R̄ が 2 組
    expect(net.netlist.elements.filter((e) => e.kind === 'gate')).toHaveLength(9);
  });

  it('openTerminals: Q・Q̄ は片方だけ使えばよい。どちらも使わなければ両方', () => {
    const board = one('dLatch');
    const at = (name: string): Marker => {
      const t = terminalPositions(board.parts[0]).find((q) => q.name === name)!;
      return { x: t.x, y: t.y, label: name };
    };
    expect(openTerminals(board, [])).toHaveLength(4);
    expect(openTerminals(board, [at('d'), at('g')])).toHaveLength(2);
    expect(openTerminals(board, [at('d'), at('g'), at('q')])).toEqual([]);
    expect(openTerminals(board, [at('d'), at('g'), at('qb')])).toEqual([]);
    expect(openTerminals(board, [at('d'), at('q')])).toHaveLength(1); // 入力は数える
  });

  it('gateRingWarning: G = 1 のまま Q̄ を D に戻すと回り続けて警告が出る', () => {
    // Q̄ (6,6) → D (3,4)。G (3,6) は 5 V
    const board: BoardState = {
      parts: [{ id: 'L', type: 'dLatch', x: 3, y: 5, rot: 0 }, { id: 'V', type: 'battery', x: 3, y: 6, rot: 90, value: 5 }],
      wires: wire('w', [6, 6], [8, 6], [8, 2], [3, 2], [3, 4]),
    };
    const net = boardToNetlist(board, { markers: [{ x: 3, y: 8, label: 'GND' }], probes: [] });
    const sim = simulate(net.netlist, { duration: 0.05 });
    expect(gateRingWarning(board, sim)).toBe(GATE_RING_WARNING);
    expect(gateRingWarning(board, { warnings: [] })).toBeNull();
  });

  it('SR は id 132、D と D-FF は id 133 のクリアで在庫に入る', () => {
    expect(LATCHES.map(debutStageOf)).toEqual([132, 133, 133]);
    for (const t of LATCHES) expect(labUnlockedTypes()).toContain(t);
    const clear = { clear: true, precision: false, cost: false };
    const s1 = applyClear(createInitialSave(), 132, clear, { parts: [], wires: [] }).save;
    expect(LATCHES.map((t) => isInStock(s1, t))).toEqual([true, false, false]);
    const s2 = applyClear(s1, 133, clear, { parts: [], wires: [] }).save;
    expect(LATCHES.map((t) => isInStock(s2, t))).toEqual([true, true, true]);
  });
});
