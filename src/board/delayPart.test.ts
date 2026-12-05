// 遅延の IC の部品(T247): 端子・本体・回転・重なり・ネットリスト・電流・電位・焼ける・品物・信号源。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { burnText, burnedParts, partIdOf } from '../stages/burn';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { CATALOG } from './catalog';
import { DELAY_VALUES } from './eseries';
import { defaultItemKey, formatValue, itemKey, itemLabel, parseItemKey } from './items';
import { placementConflict } from './layout';
import { addPart, addWire, bodyPositions, rotatePart, terminalPositions, type BoardState } from './model';
import { boardToNetlist } from './netlist';
import { definedNodes } from './potential';
import { partTerminalCurrents } from './wireFlow';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { DEFAULT_LAB_SETTINGS } from '../stages/lab';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);

/** 電池 volts を IN に、OUT に負荷 ohms。遅延は (4,3): inp (4,3)・out (7,3)。 */
function delayBoard(volts: number, seconds: number, ohms: number, withLoadGround = true) {
  let b = addPart(EMPTY, { type: 'battery', x: 2, y: 3, rot: 90, value: volts }); // pos (2,3) neg (2,5)
  b = addPart(b, { type: 'delay', x: 4, y: 3, rot: 0, value: seconds });
  b = addPart(b, { type: 'resistor', x: 7, y: 3, rot: 90, value: ohms }); // a (7,3) b (7,5)
  b = addWire(b, { x: 2, y: 3 }, { x: 4, y: 3 });
  const markers = [
    { label: 'GND', x: 2, y: 5 },
    { label: 'OUT', x: 7, y: 3 },
  ];
  if (withLoadGround) markers.push({ label: 'GND', x: 7, y: 5 });
  return { board: b, markers };
}

describe('遅延の形(T247)', () => {
  it('端子は inp (0,0)・out (3,0)、本体は NOT ゲートと同じ 4 点', () => {
    const b = addPart(EMPTY, { type: 'delay', x: 4, y: 5, value: 0.3 });
    const part = b.parts[0];
    expect(CATALOG.delay).toMatchObject({ label: '遅延', valueKind: 'seconds', placeable: true });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['inp', 'out']);
    expect(pts(terminalPositions(part))).toEqual(['4,5', '7,5']);
    const not = addPart(EMPTY, { type: 'gateNot', x: 4, y: 5 }).parts[0];
    expect(pts(bodyPositions(part))).toEqual(pts(bodyPositions(not)));
  });

  it('4 方向の回転: (dx, dy) → (−dy, dx)', () => {
    const expected: Record<number, string[]> = { 0: ['4,5', '7,5'], 90: ['4,5', '4,8'], 180: ['4,5', '1,5'], 270: ['4,5', '4,2'] };
    for (const rot of [0, 90, 180, 270] as const) {
      expect(pts(terminalPositions({ type: 'delay', x: 4, y: 5, rot })), `${rot}°`).toEqual(expected[rot]);
    }
    let b = addPart(EMPTY, { type: 'delay', x: 4, y: 5, value: 0.3 });
    for (let i = 0; i < 4; i++) b = rotatePart(b, b.parts[0].id);
    expect(b.parts[0]).toMatchObject({ x: 4, y: 5, rot: 0 });
  });

  it('placementConflict: 本体に重なる部品は置けない', () => {
    const b = addPart(EMPTY, { type: 'delay', x: 4, y: 5, value: 0.3 });
    const onBody = addPart(b, { type: 'resistor', x: 5, y: 5, rot: 0 });
    expect(placementConflict(onBody, onBody.parts[1], onBody.parts[1].id)).not.toBeNull();
  });
});

describe('遅延のネットリスト・電流・電位(T247)', () => {
  it('boardToNetlist が inp・out・seconds を渡す。0.01 s・刻み 1e-3 で OUT はステップ 9 まで 0、10 から 4.9950 V', () => {
    const { board, markers } = delayBoard(5, 0.01, 1000);
    const { netlist, markerNodes } = boardToNetlist(board, { markers, probes: [] });
    const el = netlist.elements.find((e) => e.kind === 'delay');
    expect(el).toMatchObject({ kind: 'delay', id: board.parts[1].id, seconds: 0.01 });
    if (el?.kind !== 'delay') return;
    expect(el.out).toBe(markerNodes.OUT);
    const sim = simulate(netlist, { duration: 0.02, dt: 1e-3 });
    const v = sim.voltages[markerNodes.OUT];
    expect(Math.abs(v[9])).toBeLessThan(1e-9);
    expect(Math.abs(v[10] - 4.995)).toBeLessThanOrEqual(4.995e-3);
  });

  it('partTerminalCurrents: inp は 0、out は <id>:out', () => {
    const { board, markers } = delayBoard(5, 0.01, 1000);
    const { netlist } = boardToNetlist(board, { markers, probes: [] });
    const sim = simulate(netlist, { duration: 0.02, dt: 1e-3 });
    const part = board.parts[1];
    const iout = sim.currents[`${part.id}:out`][12];
    expect(Math.abs(iout)).toBeGreaterThan(1e-3);
    const [inp, out] = partTerminalCurrents(part, sim, 12);
    expect(inp).toBe(0);
    expect(out).toBeCloseTo(-iout, 12);
  });

  it('definedNodes: OUT は GND に対して決まる。入力だけつないだ節点は決まらない', () => {
    const { board, markers } = delayBoard(5, 0.01, 1000, false);
    const r = boardToNetlist(board, { markers, probes: [] });
    const el = r.netlist.elements.find((e) => e.kind === 'delay');
    if (el?.kind !== 'delay') throw new Error('遅延がありません');
    expect(definedNodes(r.netlist, 0)[el.out]).toBe(true);
    const lone = addPart(EMPTY, { type: 'delay', x: 4, y: 4, value: 0.01 });
    const r2 = boardToNetlist(addWire(lone, { x: 4, y: 4 }, { x: 2, y: 4 }), { markers: [{ label: 'GND', x: 0, y: 0 }], probes: [] });
    const d = r2.netlist.elements.find((e) => e.kind === 'delay');
    if (d?.kind !== 'delay') throw new Error('遅延がありません');
    expect(definedNodes(r2.netlist, 0)[d.inp]).toBe(false);
  });
});

describe('遅延が焼ける(T247)', () => {
  const heat = (ohms: number) => {
    const { board, markers } = delayBoard(9, 0.01, ohms);
    const { netlist } = boardToNetlist(board, { markers, probes: [] });
    const dt = 1e-3;
    const sim = simulate(netlist, { duration: 0.5, dt });
    return { part: board.parts[1], list: burnedParts(netlist, sim, dt, partIdOf) };
  };

  it('OUT を 10 Ω で GND へ(約 0.74 A)すると焼ける。1 kΩ では焼けない', () => {
    const a = heat(10);
    const d = a.list.filter((b) => b.kind === 'delay');
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ partId: a.part.id, kind: 'delay' });
    expect(burnText(d[0])).toContain('遅延の出力に');
    expect(heat(1000).list).toEqual([]);
  });
});

describe('遅延の品物・値段・回路ファイル(T247)', () => {
  it('キー delay:0.3・名前「遅延 300 ms」・値段 80・初登場 109', () => {
    expect(itemKey('delay', 0.3)).toBe('delay:0.3');
    expect(defaultItemKey('delay')).toBe('delay:0.3');
    expect(parseItemKey('delay:0.3')).toEqual({ type: 'delay', value: 0.3 });
    expect(parseItemKey('delay:0.07')).toBeNull();
    expect(itemLabel('delay:0.3')).toBe('遅延 300 ms');
    expect(PRICES.delay).toBe(80);
    expect(PART_DEBUT_STAGE.delay).toBe(109);
    for (const v of DELAY_VALUES) expect(parseItemKey(itemKey('delay', v))).toEqual({ type: 'delay', value: v });
  });

  it('formatValue: 2 ms・50 ms・500 ms', () => {
    expect(formatValue('delay', 0.002)).toBe('2 ms');
    expect(formatValue('delay', 0.05)).toBe('50 ms');
    expect(formatValue('delay', 0.5)).toBe('500 ms');
  });

  it('実験室の回路ファイルで、遅延とはじいた音の信号源を含む盤面が読み書きできる', () => {
    let b = addPart(EMPTY, { type: 'delay', x: 2, y: 3, rot: 90, value: 0.3 });
    b = addPart(b, { type: 'acSource', x: 2, y: 8, rot: 0, params: { amplitude: 1, hz: 500, wave: 'pluck' } });
    const parsed = parseLabFile(stringifyLabFile(toLabFile('エコー', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed).toBe(true);
    if (!('file' in parsed)) return;
    expect(parsed.file.board.parts[0]).toMatchObject({ type: 'delay', x: 2, y: 3, rot: 90, value: 0.3 });
    expect(parsed.file.board.parts[1].params).toMatchObject({ wave: 'pluck', hz: 500, amplitude: 1 });
  });
});
