import { describe, expect, it } from 'vitest';
import { insertOnWire } from './wireInsert';
import { addPart } from './model';
import type { BoardState, GridPoint, PlacedPart, Wire } from './model';
import { boardToNetlist } from './netlist';
import { simulate } from '../sim/transient';

const w = (id: string, from: GridPoint, to: GridPoint, fixed?: true): Wire => (fixed ? { id, from, to, fixed } : { id, from, to });
const board = (wires: Wire[], parts: PlacedPart[] = []): BoardState => ({ parts, wires });
const res = (x: number, y: number, rot: 0 | 90 | 180 | 270 = 0) => ({ type: 'resistor' as const, x, y, rot });
const ends = (b: BoardState): string[] => b.wires.map((x) => `${x.from.x},${x.from.y}-${x.to.x},${x.to.y}`).sort();

describe('insertOnWire', () => {
  it('1 本の横の配線の上に置くと、配線は 2 本に切れる', () => {
    const r = insertOnWire(board([w('w1', { x: 0, y: 3 }, { x: 6, y: 3 })]), res(2, 3));
    expect(r).not.toBeNull();
    expect(ends(r!)).toEqual(['0,3-2,3', '4,3-6,3']);
  });

  it('ちょうど同じ長さの配線は、なくなる', () => {
    const r = insertOnWire(board([w('w1', { x: 2, y: 3 }, { x: 4, y: 3 })]), res(2, 3));
    expect(r?.wires).toEqual([]);
  });

  it('縦の配線に縦の部品(rot 90)', () => {
    const r = insertOnWire(board([w('w1', { x: 3, y: 0 }, { x: 3, y: 6 })]), res(3, 2, 90));
    expect(ends(r!)).toEqual(['3,0-3,2', '3,4-3,6']);
  });

  it('向きが逆(to が小さい側)の配線でも、向きを保って切る', () => {
    const r = insertOnWire(board([w('w1', { x: 6, y: 3 }, { x: 0, y: 3 })]), res(2, 3));
    expect(ends(r!)).toEqual(['2,3-0,3', '6,3-4,3']);
  });

  it('同じ直線上でつながった 2 本の上にも入る(つなぎ目が間の点でもよい)', () => {
    const r = insertOnWire(board([w('w1', { x: 0, y: 3 }, { x: 3, y: 3 }), w('w2', { x: 3, y: 3 }, { x: 6, y: 3 })]), res(2, 3));
    expect(ends(r!)).toEqual(['0,3-2,3', '4,3-6,3']);
  });

  it('入らない: 配線と直角', () => {
    expect(insertOnWire(board([w('w1', { x: 0, y: 3 }, { x: 6, y: 3 })]), res(3, 2, 90))).toBeNull();
  });

  it('入らない: 端子の片方が配線の外', () => {
    expect(insertOnWire(board([w('w1', { x: 0, y: 3 }, { x: 3, y: 3 })]), res(2, 3))).toBeNull();
  });

  it('入らない: 2 本の間にすきまがある', () => {
    const b = board([w('w1', { x: 0, y: 3 }, { x: 3, y: 3 }), w('w2', { x: 4, y: 3 }, { x: 6, y: 3 })]);
    expect(insertOnWire(b, res(2, 3))).toBeNull();
  });

  it('入らない: 間の点に別の配線の端がある(T 字)', () => {
    const b = board([w('w1', { x: 0, y: 3 }, { x: 6, y: 3 }), w('w2', { x: 3, y: 3 }, { x: 3, y: 6 })]);
    expect(insertOnWire(b, res(2, 3))).toBeNull();
  });

  it('入らない: 間の点を別の配線が横切る', () => {
    const b = board([w('w1', { x: 0, y: 3 }, { x: 6, y: 3 }), w('w2', { x: 3, y: 0 }, { x: 3, y: 6 })]);
    expect(insertOnWire(b, res(2, 3))).toBeNull();
  });

  it('入らない: 固定の配線の上', () => {
    expect(insertOnWire(board([w('fw1', { x: 0, y: 3 }, { x: 6, y: 3 }, true)]), res(2, 3))).toBeNull();
  });

  it('入らない: 間の点に別の部品・測定点がある', () => {
    const wire = w('w1', { x: 0, y: 3 }, { x: 6, y: 3 });
    const other: PlacedPart = { id: 'p1', type: 'resistor', x: 3, y: 2, rot: 90 }; // 本体 (3,3)
    expect(insertOnWire(board([wire], [other]), res(2, 3))).toBeNull();
    expect(insertOnWire(board([wire]), res(2, 3), undefined, [{ x: 3, y: 3 }])).toBeNull();
    expect(insertOnWire(board([wire]), res(2, 3), undefined, [{ x: 2, y: 3 }])).not.toBeNull(); // 端の点はよい
  });

  it('ignoreId の部品は間の点を塞がない', () => {
    const wire = w('w1', { x: 0, y: 3 }, { x: 6, y: 3 });
    const self: PlacedPart = { id: 'p1', type: 'resistor', x: 2, y: 3, rot: 0 };
    expect(insertOnWire(board([wire], [self]), self)).toBeNull();
    expect(insertOnWire(board([wire], [self]), self, 'p1')).not.toBeNull();
  });

  it('入らない: 3 端子の部品', () => {
    expect(insertOnWire(board([w('w1', { x: 0, y: 3 }, { x: 8, y: 3 })]), { type: 'npn', x: 2, y: 3, rot: 0 })).toBeNull();
  });

  it('つながり: 入れた抵抗が直列になり、両側は短絡しない', () => {
    // 電池(縦)の + から上の配線を回って GND へ戻る。上の配線の途中に 1 kΩ を入れる
    let b = addPart({ parts: [], wires: [] }, { type: 'battery', x: 0, y: 0, rot: 90, value: 9 }); // pos (0,0) neg (0,2)
    b = {
      ...b,
      wires: [w('w1', { x: 0, y: 0 }, { x: 6, y: 0 }), w('w2', { x: 6, y: 0 }, { x: 6, y: 4 }), w('w3', { x: 6, y: 4 }, { x: 0, y: 4 }), w('w4', { x: 0, y: 2 }, { x: 0, y: 4 })],
    };
    const cut = insertOnWire(b, res(2, 0));
    expect(cut).not.toBeNull();
    const withR = addPart(cut!, { type: 'resistor', x: 2, y: 0, value: 1000 });
    const ctx = { markers: [{ label: 'GND', x: 0, y: 4 }], probes: [] };
    const { netlist } = boardToNetlist(withR, ctx);
    const r = netlist.elements.find((e) => e.kind === 'resistor');
    if (!r || r.kind !== 'resistor') throw new Error('unexpected');
    expect(r.a).not.toBe(r.b);
    const sim = simulate(netlist, { duration: 0.01 });
    expect(sim.times.length).toBeGreaterThan(1);
    // 切らずに置くと両端が配線の途中に乗って短絡する(=入れる意味がある)
    const shorted = boardToNetlist(addPart(b, { type: 'resistor', x: 2, y: 0, value: 1000 }), ctx).netlist.elements.find((e) => e.kind === 'resistor');
    if (!shorted || shorted.kind !== 'resistor') throw new Error('unexpected');
    expect(shorted.a).toBe(shorted.b);
  });
});
