// トランスの部品(T189): 端子・本体・回転・重なり・ネットリスト・電流・電位・品物。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { CATALOG } from './catalog';
import { TRANSFORMER_RATIOS } from './eseries';
import { defaultItemKey, formatValue, itemKey, itemLabel, parseItemKey } from './items';
import { placementConflict } from './layout';
import { addPart, addWire, bodyPositions, rotatePart, terminalPositions, validateBoard, type BoardState } from './model';
import { boardToNetlist } from './netlist';
import { definedNodes } from './potential';
import { partTerminalCurrents } from './wireFlow';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { DEFAULT_LAB_SETTINGS } from '../stages/lab';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);

/** 固定の信号源(141.4 V・60 Hz)を一次に、二次の s1 に 1 kΩ。GND は p2 側と s2 側の 2 点(まとめて節点 0)。 */
function stepdown(withSecondaryGround = true): { board: BoardState; markers: { label: string; x: number; y: number }[] } {
  let b = addPart(EMPTY, { type: 'acSource', x: 0, y: 2, rot: 90, params: { amplitude: 141.4, hz: 60, wave: 'sine', offset: 0 } }); // pos (0,2) neg (0,4)
  b = addPart(b, { type: 'transformer', x: 2, y: 3, rot: 0, value: 10 }); // p1 (2,2) p2 (2,4) s1 (5,2) s2 (5,4)
  b = addPart(b, { type: 'resistor', x: 5, y: 2, rot: 90, value: 1000 }); // a (5,2) b (5,4)
  b = addWire(b, { x: 0, y: 2 }, { x: 2, y: 2 });
  b = addWire(b, { x: 0, y: 4 }, { x: 2, y: 4 });
  const markers = [{ label: 'GND', x: 0, y: 4 }, { label: 'OUT', x: 5, y: 2 }];
  if (withSecondaryGround) markers.push({ label: 'GND', x: 5, y: 4 });
  return { board: b, markers };
}

describe('トランスの形(T189)', () => {
  it('端子は p1 (0,−1)・p2 (0,1)・s1 (3,−1)・s2 (3,1)、本体は (1..2, −1..1) の 6 点', () => {
    const b = addPart(EMPTY, { type: 'transformer', x: 4, y: 5 });
    const part = b.parts[0];
    expect(part.value).toBe(10);
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['p1', 'p2', 's1', 's2']);
    expect(pts(terminalPositions(part))).toEqual(['4,4', '4,6', '7,4', '7,6']);
    expect(pts(bodyPositions(part)).sort()).toEqual(['5,4', '5,5', '5,6', '6,4', '6,5', '6,6']);
    expect(pts(bodyPositions(part))).not.toContain('4,5'); // 基準点は端子でも本体でもない
  });

  it('4 方向の回転: オフセットは (dx, dy) → (−dy, dx)、中心 (1,0) は動かない', () => {
    const expected: Record<number, string[]> = {
      0: ['4,4', '4,6', '7,4', '7,6'],
      90: ['5,5', '3,5', '5,8', '3,8'],
      180: ['4,6', '4,4', '1,6', '1,4'],
      270: ['3,5', '5,5', '3,2', '5,2'],
    };
    for (const rot of [0, 90, 180, 270] as const) {
      const part = { type: 'transformer' as const, x: 4, y: 5, rot };
      expect(pts(terminalPositions(part)), `${rot}°`).toEqual(expected[rot]);
    }
    let b = addPart(EMPTY, { type: 'transformer', x: 4, y: 5 });
    const center = (bb: BoardState): string => {
      const p = bb.parts[0];
      const c = [[1, 0], [0, 1], [-1, 0], [0, -1]][p.rot / 90];
      return `${p.x + c[0]},${p.y + c[1]}`;
    };
    for (let i = 0; i < 4; i++) {
      const before = center(b);
      b = rotatePart(b, b.parts[0].id);
      expect(center(b)).toBe(before);
    }
    expect(b.parts[0]).toMatchObject({ x: 4, y: 5, rot: 0 });
  });

  it('placementConflict: 本体に重なる部品は置けず、端子どうしは重ねられる', () => {
    const b = addPart(EMPTY, { type: 'transformer', x: 4, y: 5 });
    const onBody = addPart(b, { type: 'resistor', x: 5, y: 5, rot: 0 });
    expect(placementConflict(onBody, onBody.parts[1], onBody.parts[1].id)).not.toBeNull();
    const onTerm = addPart(b, { type: 'resistor', x: 2, y: 4, rot: 0 }); // b (4,4) = p1
    expect(placementConflict(onTerm, onTerm.parts[1], onTerm.parts[1].id)).toBeNull();
    const onCenter = addPart(b, { type: 'resistor', x: 2, y: 5, rot: 0 }); // b (4,5) = 基準点(端子でない)
    expect(placementConflict(onCenter, onCenter.parts[1], onCenter.parts[1].id)).toBeNull();
  });
});

describe('トランスのネットリスト・電流・電位(T189)', () => {
  it('boardToNetlist が p1・p2・s1・s2 と ratio を渡し、10:1 で OUT の最大は 13.828 V(T188 と同じ)', () => {
    const { board, markers } = stepdown();
    const { netlist, markerNodes } = boardToNetlist(board, { markers, probes: [] });
    const el = netlist.elements.find((e) => e.kind === 'transformer');
    expect(el).toMatchObject({ kind: 'transformer', id: board.parts[1].id, p2: 0, s2: 0, ratio: 10 });
    if (el?.kind !== 'transformer') return;
    const src = netlist.elements.find((e) => e.kind === 'acSource');
    expect(src?.kind === 'acSource' && src.pos).toBe(el.p1);
    expect(el.s1).toBe(markerNodes.OUT);
    const sim = simulate(netlist, { duration: 0.05, dt: 1e-4 });
    const out = sim.voltages[markerNodes.OUT];
    const max = Math.max(...out);
    expect(Math.abs(max - 13.828)).toBeLessThanOrEqual(13.828 * 0.005);
  });

  it('partTerminalCurrents: p1 = <id>:p、p2 = −<id>:p、s1 = <id>:s、s2 = −<id>:s', () => {
    const { board, markers } = stepdown();
    const { netlist } = boardToNetlist(board, { markers, probes: [] });
    const sim = simulate(netlist, { duration: 0.02, dt: 1e-4 });
    const part = board.parts[1];
    const n = 100;
    const ip = sim.currents[`${part.id}:p`][n];
    const is = sim.currents[`${part.id}:s`][n];
    expect(Math.abs(ip)).toBeGreaterThan(1e-4);
    expect(Math.abs(is)).toBeGreaterThan(1e-4);
    const [a, b, c, d] = partTerminalCurrents(part, sim, n);
    expect(a).toBeCloseTo(ip, 12);
    expect(b).toBeCloseTo(-ip, 12);
    expect(c).toBeCloseTo(is, 12);
    expect(d).toBeCloseTo(-is, 12);
  });

  it('definedNodes: 二次をどこにもつながないと二次の節点は不定(一次と二次はつながない)', () => {
    const floating = stepdown(false);
    const r1 = boardToNetlist(floating.board, { markers: floating.markers, probes: [] });
    const el = r1.netlist.elements.find((e) => e.kind === 'transformer');
    if (el?.kind !== 'transformer') throw new Error('トランスがありません');
    const def = definedNodes(r1.netlist, 0);
    expect(def[el.p1]).toBe(true);
    expect(def[el.s1]).toBe(false);
    expect(def[el.s2]).toBe(false);
    const grounded = stepdown(true);
    const r2 = boardToNetlist(grounded.board, { markers: grounded.markers, probes: [] });
    expect(definedNodes(r2.netlist, 0).every(Boolean)).toBe(true);
  });
});

describe('トランスの品物と値(T189)', () => {
  it('値の候補は巻数比 1・2・5・10・20、既定 10', () => {
    expect(TRANSFORMER_RATIOS).toEqual([1, 2, 5, 10, 20]);
    expect(CATALOG.transformer).toMatchObject({ label: 'トランス', valueKind: 'ratio', defaultValue: 10, placeable: true });
  });

  it('キー・書式・表示名と、候補にない値の拒否', () => {
    expect(itemKey('transformer', 10)).toBe('transformer:10');
    expect(defaultItemKey('transformer')).toBe('transformer:10');
    expect(formatValue('transformer', 10)).toBe('10:1');
    expect(formatValue('transformer', 2)).toBe('2:1');
    expect(itemLabel('transformer:10')).toBe('トランス 10:1');
    expect(parseItemKey('transformer:10')).toEqual({ type: 'transformer', value: 10 });
    expect(parseItemKey('transformer:3')).toBeNull();
    expect(parseItemKey('transformer')).toBeNull();
  });

  it('validateBoard は候補にない巻数比を弾く', () => {
    const limits = { transformer: 1 };
    const ok = addPart(EMPTY, { type: 'transformer', x: 2, y: 3, value: 5 });
    expect(validateBoard(ok, { cols: 13, rows: 13, limits })).toEqual([]);
    const bad = addPart(EMPTY, { type: 'transformer', x: 2, y: 3, value: 3 });
    expect(validateBoard(bad, { cols: 13, rows: 13, limits })).toHaveLength(1);
  });

  it('実験室の回路ファイルでトランスを含む盤面が読み書きでき、候補にない値は拒まれる', () => {
    const b = addPart(EMPTY, { type: 'transformer', x: 2, y: 3, value: 2 });
    const text = stringifyLabFile(toLabFile('トランス', DEFAULT_LAB_SETTINGS, b));
    const parsed = parseLabFile(text);
    expect('file' in parsed && parsed.file.board.parts[0]).toMatchObject({ type: 'transformer', value: 2 });
    const bad = parseLabFile(text.replace('"value": 2', '"value": 3'));
    expect('error' in bad).toBe(true);
  });
});
