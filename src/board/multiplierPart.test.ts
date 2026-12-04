// 掛け算器の部品(T231): 端子・本体・回転・重なり・ネットリスト・電流・電位・焼ける・品物。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { burnText, burnedParts, partIdOf } from '../stages/burn';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { CATALOG } from './catalog';
import { defaultItemKey, itemKey, itemLabel, parseItemKey } from './items';
import { placementConflict } from './layout';
import { addPart, addWire, bodyPositions, rotatePart, terminalPositions, type BoardState } from './model';
import { boardToNetlist } from './netlist';
import { definedNodes } from './potential';
import { partTerminalCurrents } from './wireFlow';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { DEFAULT_LAB_SETTINGS } from '../stages/lab';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);

/** 電池 vx を X、電池 vy を Y に、OUT に負荷 ohms。掛け算器は (4,4): x (4,3)・y (4,5)・out (7,4)。 */
function mulBoard(vx: number, vy: number, ohms: number, withLoadGround = true) {
  let b = addPart(EMPTY, { type: 'battery', x: 2, y: 3, rot: 90, value: vx }); // pos (2,3) neg (2,5)
  b = addPart(b, { type: 'battery', x: 2, y: 6, rot: 90, value: vy }); // pos (2,6) neg (2,8)
  b = addPart(b, { type: 'multiplier', x: 4, y: 4, rot: 0 });
  b = addPart(b, { type: 'resistor', x: 7, y: 4, rot: 90, value: ohms }); // a (7,4) b (7,6)
  b = addWire(b, { x: 2, y: 3 }, { x: 4, y: 3 });
  b = addWire(b, { x: 2, y: 6 }, { x: 4, y: 6 });
  b = addWire(b, { x: 4, y: 6 }, { x: 4, y: 5 });
  const markers = [
    { label: 'GND', x: 2, y: 5 },
    { label: 'GND', x: 2, y: 8 },
    { label: 'OUT', x: 7, y: 4 },
  ];
  if (withLoadGround) markers.push({ label: 'GND', x: 7, y: 6 });
  return { board: b, markers };
}

describe('掛け算器の形(T231)', () => {
  it('端子は x (0,−1)・y (0,1)・out (3,0)、本体は論理ゲートと同じ 4 点', () => {
    const b = addPart(EMPTY, { type: 'multiplier', x: 4, y: 5 });
    const part = b.parts[0];
    expect(part.value).toBeUndefined();
    expect(CATALOG.multiplier).toMatchObject({ label: '掛け算器', valueKind: null, placeable: true });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['x', 'y', 'out']);
    expect(pts(terminalPositions(part))).toEqual(['4,4', '4,6', '7,5']);
    expect(pts(bodyPositions(part)).sort()).toEqual(['5,4', '5,5', '5,6', '6,5']);
    const gate = addPart(EMPTY, { type: 'gateNand', x: 4, y: 5 }).parts[0];
    expect(pts(bodyPositions(part))).toEqual(pts(bodyPositions(gate)));
  });

  it('4 方向の回転: (dx, dy) → (−dy, dx)', () => {
    const expected: Record<number, string[]> = {
      0: ['4,4', '4,6', '7,5'],
      90: ['5,5', '3,5', '4,8'],
      180: ['4,6', '4,4', '1,5'],
      270: ['3,5', '5,5', '4,2'],
    };
    for (const rot of [0, 90, 180, 270] as const) {
      expect(pts(terminalPositions({ type: 'multiplier', x: 4, y: 5, rot })), `${rot}°`).toEqual(expected[rot]);
    }
    let b = addPart(EMPTY, { type: 'multiplier', x: 4, y: 5 });
    for (let i = 0; i < 4; i++) b = rotatePart(b, b.parts[0].id);
    expect(b.parts[0]).toMatchObject({ x: 4, y: 5, rot: 0 });
  });

  it('placementConflict: 本体に重なる部品は置けない', () => {
    const b = addPart(EMPTY, { type: 'multiplier', x: 4, y: 5 });
    const onBody = addPart(b, { type: 'resistor', x: 5, y: 5, rot: 0 });
    expect(placementConflict(onBody, onBody.parts[1], onBody.parts[1].id)).not.toBeNull();
  });
});

describe('掛け算器のネットリスト・電流・電位(T231)', () => {
  it('boardToNetlist が x・y・out を渡し、9 V × 5 V ÷ 10 で OUT が 4.4955 V(T230 と同じ)', () => {
    const { board, markers } = mulBoard(9, 5, 1000);
    const { netlist, markerNodes } = boardToNetlist(board, { markers, probes: [] });
    const el = netlist.elements.find((e) => e.kind === 'multiplier');
    expect(el).toMatchObject({ kind: 'multiplier', id: board.parts[2].id });
    if (el?.kind !== 'multiplier') return;
    expect(el.out).toBe(markerNodes.OUT);
    const sim = simulate(netlist, { duration: 0.003, dt: 1e-3 });
    const v = sim.voltages[markerNodes.OUT][3];
    expect(Math.abs(v - 4.4955)).toBeLessThanOrEqual(4.4955e-3);
  });

  it('partTerminalCurrents: x・y は 0、out は <id>:out', () => {
    const { board, markers } = mulBoard(9, 5, 1000);
    const { netlist } = boardToNetlist(board, { markers, probes: [] });
    const sim = simulate(netlist, { duration: 0.003, dt: 1e-3 });
    const part = board.parts[2];
    const iout = sim.currents[`${part.id}:out`][3];
    expect(Math.abs(iout)).toBeGreaterThan(1e-3);
    const [x, y, out] = partTerminalCurrents(part, sim, 3);
    expect(x).toBe(0);
    expect(y).toBe(0);
    expect(out).toBeCloseTo(-iout, 12);
  });

  it('definedNodes: OUT は GND に対して決まる。入力だけつないだ節点は決まらない', () => {
    const { board, markers } = mulBoard(9, 5, 1000, false); // 負荷の下を GND につながない
    const r = boardToNetlist(board, { markers, probes: [] });
    const el = r.netlist.elements.find((e) => e.kind === 'multiplier');
    if (el?.kind !== 'multiplier') throw new Error('掛け算器がありません');
    const def = definedNodes(r.netlist, 0);
    expect(def[el.out]).toBe(true);
    const lone = addPart(EMPTY, { type: 'multiplier', x: 4, y: 4 });
    const r2 = boardToNetlist(addWire(lone, { x: 4, y: 3 }, { x: 2, y: 3 }), { markers: [{ label: 'GND', x: 0, y: 0 }], probes: [] });
    const m = r2.netlist.elements.find((e) => e.kind === 'multiplier');
    if (m?.kind !== 'multiplier') throw new Error('掛け算器がありません');
    expect(definedNodes(r2.netlist, 0)[m.x]).toBe(false);
  });
});

describe('掛け算器が焼ける(T231)', () => {
  const heat = (ohms: number) => {
    const { board, markers } = mulBoard(9, 9, ohms);
    const { netlist } = boardToNetlist(board, { markers, probes: [] });
    const dt = 1e-3;
    const sim = simulate(netlist, { duration: 0.5, dt });
    return { part: board.parts[2], list: burnedParts(netlist, sim, dt, partIdOf) };
  };

  it('OUT を 10 Ω で GND へ(8.1 V・約 0.74 A)すると焼ける。1 kΩ では焼けない', () => {
    const a = heat(10);
    const mul = a.list.filter((b) => b.kind === 'multiplier'); // 10 Ω の抵抗も熱で焼ける
    expect(mul).toHaveLength(1);
    expect(mul[0]).toMatchObject({ partId: a.part.id, kind: 'multiplier' });
    expect(burnText(mul[0])).toContain('掛け算器の出力に');
    expect(heat(1000).list).toEqual([]);
  });
});

describe('掛け算器の品物・値段・回路ファイル(T231)', () => {
  it('キーは multiplier、名前は「掛け算器」、値段 80、初登場 99', () => {
    expect(itemKey('multiplier')).toBe('multiplier');
    expect(defaultItemKey('multiplier')).toBe('multiplier');
    expect(parseItemKey('multiplier')).toEqual({ type: 'multiplier' });
    expect(itemLabel('multiplier')).toBe('掛け算器');
    expect(PRICES.multiplier).toBe(80);
    expect(PART_DEBUT_STAGE.multiplier).toBe(99);
  });

  it('実験室の回路ファイルで掛け算器を含む盤面が読み書きできる', () => {
    const b = addPart(EMPTY, { type: 'multiplier', x: 2, y: 3, rot: 90 });
    const parsed = parseLabFile(stringifyLabFile(toLabFile('掛け算', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed && parsed.file.board.parts[0]).toMatchObject({ type: 'multiplier', x: 2, y: 3, rot: 90 });
  });
});
