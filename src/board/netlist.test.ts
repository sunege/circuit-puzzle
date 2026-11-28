import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { readProbe } from '../sim/probe';
import { addPart, addWire, type BoardState } from './model';
import { boardToNetlist, type NetlistContext } from './netlist';

const EMPTY: BoardState = { parts: [], wires: [] };
const ctx: NetlistContext = {
  markers: [
    { label: 'GND', x: 0, y: 4 },
    { label: 'OUT', x: 4, y: 2 },
  ],
  probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
};

/**
 * 分圧回路:
 *   電池(rot 90): pos (0,0) neg (0,2)
 *   R1 (rot 0) 20k: a (0,0) b (2,0)    ← pos から OUT へ
 *   R2 (rot 90) 10k: a (2,0) b (2,2)   ← OUT から GND へ
 */
function divider(): BoardState {
  let b = addPart(EMPTY, { type: 'battery', x: 0, y: 0, rot: 90, value: 9 }); // pos (0,0) neg (0,2)
  b = addPart(b, { type: 'resistor', x: 0, y: 0, rot: 0, value: 20000 }); // a (0,0) b (2,0)
  b = addPart(b, { type: 'resistor', x: 2, y: 0, rot: 90, value: 10000 }); // a (2,0) b (2,2)
  b = addWire(b, { x: 0, y: 2 }, { x: 0, y: 4 }); // neg → GND
  b = addWire(b, { x: 2, y: 2 }, { x: 2, y: 4 });
  b = addWire(b, { x: 2, y: 4 }, { x: 0, y: 4 });
  b = addWire(b, { x: 2, y: 0 }, { x: 4, y: 2 }); // OUT マーカーへ
  return b;
}

describe('boardToNetlist', () => {
  it('分圧回路をシミュレートすると OUT が 3.0 V', () => {
    const { netlist, markerNodes, probes } = boardToNetlist(divider(), ctx);
    expect(markerNodes.GND).toBe(0);
    expect(markerNodes.OUT).toBeGreaterThan(0);
    const result = simulate(netlist, { duration: 0.01 });
    const out = readProbe(result, probes[0]);
    // 電池の内部抵抗 0.1 Ω のぶん 10 µV ほど下がる
    expect(out[out.length - 1]).toBeCloseTo(3.0, 3);
  });

  it('同じ格子点の端子どうしが同じ節点になる', () => {
    const b = addPart(addPart(EMPTY, { type: 'resistor', x: 0, y: 0, value: 100 }), {
      type: 'resistor',
      x: 2,
      y: 0,
      value: 200,
    });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 0, y: 0 }], probes: [] });
    const [r1, r2] = netlist.elements;
    if (r1.kind !== 'resistor' || r2.kind !== 'resistor') throw new Error('unexpected');
    expect(r1.b).toBe(r2.a);
    expect(r1.a).toBe(0);
    expect(r2.b).not.toBe(r1.b);
    expect(netlist.nodeCount).toBe(3);
  });

  it('端子が配線の途中に乗るとつながる', () => {
    // 配線 (0,0)-(4,0) の途中 (2,0) に抵抗の端子が来ると接続される
    let b = addWire(EMPTY, { x: 0, y: 0 }, { x: 4, y: 0 });
    b = addPart(b, { type: 'resistor', x: 2, y: 0, value: 100 }); // a (2,0) b (4,0)
    b = addPart(b, { type: 'resistor', x: 0, y: 2, value: 100 }); // a (0,2) b (2,2)
    b = addWire(b, { x: 0, y: 0 }, { x: 0, y: 2 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 9, y: 9 }], probes: [] });
    const [r1, r2] = netlist.elements;
    if (r1.kind !== 'resistor' || r2.kind !== 'resistor') throw new Error('unexpected');
    expect(r1.a).toBe(r1.b); // (2,0) も (4,0) もこの配線の上
    expect(r2.a).toBe(r1.a); // (0,2)-(0,0)-(4,0)-(2,0) はすべてつながる
  });

  it('配線の端点が別の配線の途中に来るとつながる(分岐)', () => {
    let b = addWire(EMPTY, { x: 0, y: 0 }, { x: 4, y: 0 });
    b = addWire(b, { x: 2, y: 0 }, { x: 2, y: 2 });
    b = addPart(b, { type: 'resistor', x: 2, y: 2, rot: 0, value: 100 }); // a (2,2) b (4,2)
    b = addPart(b, { type: 'resistor', x: 4, y: 0, rot: 90, value: 100 }); // a (4,0) b (4,2)
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 4, y: 2 }], probes: [] });
    const [r1, r2] = netlist.elements;
    if (r1.kind !== 'resistor' || r2.kind !== 'resistor') throw new Error('unexpected');
    expect(r1.a).toBe(r2.a); // (2,2) と (4,0) は分岐でつながる
    expect(r1.b).toBe(0);
  });

  it('途中どうしの交差はつながらない', () => {
    // 横線 (0,2)-(4,2) と縦線 (2,0)-(2,4) が (2,2) で十字に交わる
    let b = addWire(EMPTY, { x: 0, y: 2 }, { x: 4, y: 2 });
    b = addWire(b, { x: 2, y: 0 }, { x: 2, y: 4 });
    b = addPart(b, { type: 'resistor', x: 0, y: 2, rot: 270, value: 100 }); // a (0,2) b (0,0)  ← 横線の端点
    b = addPart(b, { type: 'resistor', x: 2, y: 0, rot: 0, value: 100 }); // a (2,0) b (4,0)   ← 縦線の端点
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 9, y: 9 }], probes: [] });
    const [rh, rv] = netlist.elements;
    if (rh.kind !== 'resistor' || rv.kind !== 'resistor') throw new Error('unexpected');
    expect(rh.a).not.toBe(rv.a); // 横線と縦線は別の節点
  });

  it('マーカーが配線の途中に乗るとつながる', () => {
    const b = addPart(addWire(EMPTY, { x: 0, y: 0 }, { x: 4, y: 0 }), { type: 'resistor', x: 0, y: 0, value: 100 });
    const r = boardToNetlist(b, { markers: [{ label: 'GND', x: 4, y: 0 }, { label: 'OUT', x: 2, y: 0 }], probes: [] });
    expect(r.markerNodes.OUT).toBe(0);
  });

  it('端子もマーカーもない成分には番号を振らない', () => {
    const b = addWire(EMPTY, { x: 5, y: 5 }, { x: 6, y: 6 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 0, y: 0 }], probes: [] });
    expect(netlist.nodeCount).toBe(1);
  });

  it('スイッチのイベントと電流プローブ', () => {
    let b = addPart(EMPTY, { type: 'switch', x: 0, y: 0 });
    b = addPart(b, { type: 'ammeter', x: 2, y: 0, fixed: true });
    const events = [{ t: 0.5, closed: true }];
    const r = boardToNetlist(b, {
      markers: [{ label: 'GND', x: 0, y: 0 }],
      probes: [{ kind: 'current', fixedPartId: 'p2', label: 'I' }],
      switchEvents: { switch: events },
    });
    const sw = r.netlist.elements[0];
    expect(sw.kind === 'switch' && sw.events).toEqual(events);
    expect(r.probes).toEqual([{ kind: 'current', elementId: 'p2' }]);
  });

  it('GND マーカーがなければ例外', () => {
    expect(() => boardToNetlist(EMPTY, { markers: [], probes: [] })).toThrow();
  });
});

describe('boardToNetlist: LED とツェナー(T46)', () => {
  it('LED は led、ツェナーは値を降伏電圧 vz にした zener になる', () => {
    let b = addPart(EMPTY, { type: 'led', x: 0, y: 0, rot: 0 });
    b = addPart(b, { type: 'zener', x: 0, y: 2, rot: 0, value: 4.7 });
    const { netlist } = boardToNetlist(b, ctx);
    const [led, zener] = netlist.elements;
    expect(led.kind).toBe('led');
    expect(zener).toMatchObject({ kind: 'zener', vz: 4.7 });
  });
});

describe('boardToNetlist: トランジスタ(T47)', () => {
  it('npn はベース・コレクタ・エミッタの 3 端子で、エミッタの点を GND にすると emitter が 0', () => {
    // rot 0: base (2,2)、collector (4,1)、emitter (4,3)
    let b = addPart(EMPTY, { type: 'npn', x: 2, y: 2, rot: 0 });
    b = addWire(b, { x: 4, y: 3 }, { x: 4, y: 5 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 4, y: 5 }], probes: [] });
    const [q] = netlist.elements;
    expect(q).toMatchObject({ kind: 'npn', id: 'p1', emitter: 0 });
    if (q.kind !== 'npn') throw new Error('npn ではない');
    expect(new Set([q.base, q.collector, q.emitter]).size).toBe(3);
  });
});

describe('boardToNetlist: オペアンプ(T48)', () => {
  it('opamp は −・+・out の 3 端子で、+ の点を GND にすると plus が 0', () => {
    // rot 0 で基準点 (2,2): minus (2,1)、plus (2,3)、out (5,2)
    let b = addPart(EMPTY, { type: 'opamp', x: 2, y: 2, rot: 0 });
    b = addWire(b, { x: 2, y: 3 }, { x: 2, y: 5 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 2, y: 5 }], probes: [] });
    const [u] = netlist.elements;
    expect(u).toMatchObject({ kind: 'opamp', id: 'p1', plus: 0 });
    if (u.kind !== 'opamp') throw new Error('opamp ではない');
    expect(new Set([u.plus, u.minus, u.out]).size).toBe(3);
  });
});

describe('boardToNetlist: PNP(T100)', () => {
  it('pnp はエミッタが上 (2,−1)・コレクタが下 (2,1) で、エミッタの点を GND にすると emitter が 0', () => {
    // rot 0: base (2,2)、emitter (4,1)、collector (4,3)
    let b = addPart(EMPTY, { type: 'pnp', x: 2, y: 2, rot: 0 });
    b = addWire(b, { x: 4, y: 1 }, { x: 6, y: 1 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 6, y: 1 }], probes: [] });
    const [q] = netlist.elements;
    expect(q).toMatchObject({ kind: 'pnp', id: 'p1', emitter: 0 });
    if (q.kind !== 'pnp') throw new Error('pnp ではない');
    expect(new Set([q.base, q.collector, q.emitter]).size).toBe(3);
  });
});
