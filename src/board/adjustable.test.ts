import { describe, expect, it } from 'vitest';
import { readProbe } from '../sim/probe';
import { simulate } from '../sim/transient';
import { adjustDetail, adjustedText, potResistances, POT_MIN_OHMS, varcapFarads } from './adjustable';
import { parseItemKey } from './items';
import { addPart, addWire, setPartSetting, validateBoard } from './model';
import type { BoardState } from './model';
import { boardToNetlist } from './netlist';
import type { NetlistContext } from './netlist';

const EMPTY: BoardState = { parts: [], wires: [] };

/**
 * 可変抵抗 1 個の分圧: 電池 9 V の + を b、a を GND に。中点 w に OUT。
 *   電池(rot 90): pos (0,2)、neg (0,4)。可変抵抗(rot 0): a (2,4)、b (4,4)、w (3,3)。
 */
function potDivider(setting: number): { board: BoardState; ctx: NetlistContext } {
  let b = addPart(EMPTY, { type: 'battery', x: 0, y: 2, rot: 90, value: 9 });
  b = addPart(b, { type: 'pot', x: 2, y: 4, rot: 0, value: 10000, setting });
  b = addWire(b, { x: 0, y: 4 }, { x: 0, y: 6 }); // neg → GND
  b = addWire(b, { x: 2, y: 4 }, { x: 2, y: 6 }); // a → GND
  b = addWire(b, { x: 2, y: 6 }, { x: 0, y: 6 });
  b = addWire(b, { x: 0, y: 2 }, { x: 4, y: 2 }); // pos → b
  b = addWire(b, { x: 4, y: 2 }, { x: 4, y: 4 });
  const ctx: NetlistContext = {
    markers: [
      { label: 'GND', x: 0, y: 6 },
      { label: 'OUT', x: 3, y: 3 },
    ],
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
  };
  return { board: b, ctx };
}

describe('可変抵抗', () => {
  it('9 V を分けると、s = 0.411 で中点が 3.70 V', () => {
    const { board, ctx } = potDivider(0.411);
    const { netlist, probes } = boardToNetlist(board, ctx);
    const out = readProbe(simulate(netlist, { duration: 0.01 }), probes[0]);
    expect(out[out.length - 1]).toBeCloseTo(3.7, 2);
  });

  it('ネットリストでは a–w と w–b の抵抗 2 本', () => {
    const { board, ctx } = potDivider(0.25);
    const els = boardToNetlist(board, ctx).netlist.elements.filter((e) => e.kind === 'resistor');
    expect(els.map((e) => e.id)).toEqual(['p2:aw', 'p2:wb']);
    const ohms = els.map((e) => (e.kind === 'resistor' ? e.ohms : 0));
    expect(ohms[0]).toBeCloseTo(2500, 6);
    expect(ohms[1]).toBeCloseTo(7500, 6);
  });

  it('両端に回しきっても、抵抗が 1 mΩ を下回らない', () => {
    expect(potResistances(1000, 0)).toEqual({ aw: POT_MIN_OHMS, wb: 1000 });
    expect(potResistances(1000, 1)).toEqual({ aw: 1000, wb: POT_MIN_OHMS });
    for (const s of [0, 1]) {
      const { board, ctx } = potDivider(s);
      for (const e of boardToNetlist(board, ctx).netlist.elements) {
        if (e.kind === 'resistor') expect(e.ohms).toBeGreaterThanOrEqual(1e-3);
      }
    }
  });

  it('部品の文字は全体の抵抗と割合', () => {
    expect(adjustedText({ type: 'pot', value: 10000, setting: 0.411 })).toBe('10 kΩ 41.1%');
    expect(adjustedText({ type: 'pot', value: 1000, setting: 1 })).toBe('1 kΩ 100.0%');
    expect(adjustDetail({ type: 'pot', value: 10000, setting: 0.411 })).toBe('a–w 4.11 kΩ・w–b 5.89 kΩ');
    expect(adjustedText({ type: 'resistor', value: 1000 })).toBeNull();
  });
});

describe('可変コンデンサ', () => {
  it('容量 = 最大 × 10^(s−1)(最大の 1/10〜最大)', () => {
    expect(varcapFarads(1e-4, 1)).toBeCloseTo(1e-4, 12);
    expect(varcapFarads(1e-4, 0)).toBeCloseTo(1e-5, 12);
    expect(varcapFarads(1e-4, 0.5) / 1e-4).toBeCloseTo(10 ** -0.5, 9);
    expect(varcapFarads(1e-3, 0.602) / 4e-4).toBeCloseTo(1, 3);
  });

  it('ネットリストでは今の容量のコンデンサ', () => {
    let b = addPart(EMPTY, { type: 'varcap', x: 0, y: 0, value: 1e-4, setting: 0.5 });
    b = addWire(b, { x: 2, y: 0 }, { x: 2, y: 2 });
    const { netlist } = boardToNetlist(b, { markers: [{ label: 'GND', x: 2, y: 2 }], probes: [] });
    const c = netlist.elements[0];
    expect(c.kind).toBe('capacitor');
    if (c.kind === 'capacitor') expect(c.farads / (1e-4 * 10 ** -0.5)).toBeCloseTo(1, 9);
  });

  it('部品の文字は今の容量(有効数字 3 桁)', () => {
    expect(adjustedText({ type: 'varcap', value: 1e-4, setting: 0.602 })).toBe('40.0 µF');
    expect(adjustedText({ type: 'varcap', value: 1e-4, setting: 1 })).toBe('100 µF');
    expect(adjustedText({ type: 'varcap', value: 1e-6, setting: 0 })).toBe('0.100 µF');
    expect(adjustDetail({ type: 'varcap', value: 1e-4, setting: 0.5 })).toBe('10.0 µF〜100 µF');
  });
});

describe('調整(setting)', () => {
  it('置いたときは 0.5。調整できない部品は持たない', () => {
    const b = addPart(addPart(EMPTY, { type: 'pot', x: 0, y: 2 }), { type: 'resistor', x: 4, y: 2 });
    expect(b.parts[0]).toMatchObject({ value: 10000, setting: 0.5 });
    expect(b.parts[1].setting).toBeUndefined();
  });

  it('setPartSetting は 0〜1・0.001 刻みに丸める', () => {
    const b = addPart(EMPTY, { type: 'varcap', x: 0, y: 2 });
    expect(setPartSetting(b, 'p1', 0.41149).parts[0].setting).toBe(0.411);
    expect(setPartSetting(b, 'p1', 1.5).parts[0].setting).toBe(1);
    expect(setPartSetting(b, 'p1', -0.2).parts[0].setting).toBe(0);
    expect(setPartSetting(b, 'p1', 0.5)).toBe(b); // 同じ値
    const r = addPart(EMPTY, { type: 'resistor', x: 0, y: 2 });
    expect(setPartSetting(r, 'p1', 0.3)).toBe(r);
  });

  it('交換(値の変更)しても setting は残る', async () => {
    const { setPartValue } = await import('./model');
    const b = setPartSetting(addPart(EMPTY, { type: 'pot', x: 0, y: 2 }), 'p1', 0.2);
    expect(setPartValue(b, 'p1', 1000).parts[0]).toMatchObject({ value: 1000, setting: 0.2 });
  });

  it('setting が範囲外・調整できない部品に setting がある盤は検証で弾く', () => {
    const c = { cols: 13, rows: 13, limits: { pot: 2, resistor: 1 } };
    const ok = addPart(EMPTY, { type: 'pot', x: 0, y: 2, setting: 0.3 });
    expect(validateBoard(ok, c)).toEqual([]);
    const out: BoardState = { ...ok, parts: [{ ...ok.parts[0], setting: 1.2 }] };
    expect(validateBoard(out, c).join()).toContain('調整は 0〜1');
    const none: BoardState = { ...ok, parts: [{ id: 'p1', type: 'pot', x: 0, y: 2, rot: 0, value: 10000 }] };
    expect(validateBoard(none, c).join()).toContain('調整は 0〜1');
    const wrong: BoardState = { parts: [{ id: 'p1', type: 'resistor', x: 0, y: 2, rot: 0, value: 1000, setting: 0.5 }], wires: [] };
    expect(validateBoard(wrong, c).join()).toContain('調整できない部品');
  });

  it('品物のキーは値ごと', () => {
    expect(parseItemKey('pot:10000')).toEqual({ type: 'pot', value: 10000 });
    expect(parseItemKey('varcap:0.0001')).toEqual({ type: 'varcap', value: 1e-4 });
    expect(parseItemKey('pot:2000')).toBeNull();
  });
});
