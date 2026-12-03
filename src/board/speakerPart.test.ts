// スピーカーの部品(T194): 端子・本体・回転・重なり・品物・ネットリスト・回路ファイル。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { LAB_ONLY_TYPES, CATALOG } from './catalog';
import { itemLabel, parseItemKey } from './items';
import { placementConflict } from './layout';
import { addPart, addWire, bodyPositions, rotatePart, terminalPositions, type BoardState } from './model';
import { boardToNetlist } from './netlist';
import { SPEAKER_OHMS } from './speaker';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE } from '../stages/lab';
import { typeLimitOf } from '../stages/types';
import { getStage } from '../stages';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);

describe('スピーカーの形(T194)', () => {
  it('端子 a (0,0)・b (2,0)、本体 (1,0)。値は持たない。抵抗は 8 Ω', () => {
    const b = addPart(EMPTY, { type: 'speaker', x: 4, y: 5 });
    const part = b.parts[0];
    expect(part.value).toBeUndefined();
    expect(CATALOG.speaker).toMatchObject({ label: 'スピーカー', valueKind: null, placeable: false });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['a', 'b']);
    expect(pts(terminalPositions(part))).toEqual(['4,5', '6,5']);
    expect(pts(bodyPositions(part))).toEqual(['5,5']);
    expect(SPEAKER_OHMS).toBe(8);
  });

  it('4 方向の回転で端子が (dx, dy) → (−dy, dx)、一周で元に戻る', () => {
    const expected: Record<number, string[]> = { 0: ['4,5', '6,5'], 90: ['4,5', '4,7'], 180: ['4,5', '2,5'], 270: ['4,5', '4,3'] };
    for (const rot of [0, 90, 180, 270] as const) {
      expect(pts(terminalPositions({ type: 'speaker', x: 4, y: 5, rot })), `${rot}°`).toEqual(expected[rot]);
    }
    let b = addPart(EMPTY, { type: 'speaker', x: 4, y: 5 });
    for (let i = 0; i < 4; i++) b = rotatePart(b, b.parts[0].id);
    expect(b.parts[0]).toMatchObject({ x: 4, y: 5, rot: 0 });
  });

  it('placementConflict: 本体に重なる部品は置けず、端子どうしは重ねられる', () => {
    const b = addPart(EMPTY, { type: 'speaker', x: 4, y: 5 });
    const onBody = addPart(b, { type: 'resistor', x: 5, y: 4, rot: 90 }); // a (5,4) b (5,6)。本体 (5,5) と重なる
    expect(placementConflict(onBody, onBody.parts[1], onBody.parts[1].id)).not.toBeNull();
    const onTerm = addPart(b, { type: 'resistor', x: 2, y: 5, rot: 0 }); // b (4,5) = a 端子
    expect(placementConflict(onTerm, onTerm.parts[1], onTerm.parts[1].id)).toBeNull();
  });
});

describe('スピーカーの品物・置ける所(T194)', () => {
  it('品物のキーは speaker(値なし)。実験室の品物で、ショップ・価格・登場の面には入らない', () => {
    expect(parseItemKey('speaker')).toEqual({ type: 'speaker' });
    expect(parseItemKey('speaker:8')).toBeNull();
    expect(itemLabel('speaker')).toBe('スピーカー');
    expect(LAB_ONLY_TYPES).toContain('speaker');
    expect(PRICES).not.toHaveProperty('speaker');
    expect(PART_DEBUT_STAGE).not.toHaveProperty('speaker');
  });

  it('実験室は 2 個まで、ほかの面は 0', () => {
    expect(typeLimitOf(LAB_STAGE, 'speaker')).toBe(2);
    expect(typeLimitOf(getStage(8), 'speaker')).toBe(0);
  });

  it('実験室の回路ファイルでスピーカーを含む盤面が読み書きできる', () => {
    const b = addPart(EMPTY, { type: 'speaker', x: 2, y: 3, rot: 90 });
    const parsed = parseLabFile(stringifyLabFile(toLabFile('スピーカー', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed && parsed.file.board.parts[0]).toMatchObject({ type: 'speaker', x: 2, y: 3, rot: 90 });
  });
});

describe('スピーカーのネットリスト(T194)', () => {
  it('8 Ω の抵抗になり、±1 V の信号源(内部抵抗 0.1 Ω)につなぐと振れ幅は 1 × 8 / 8.1 = 0.988 V', () => {
    let b = addPart(EMPTY, { type: 'acSource', x: 0, y: 2, rot: 90, params: { amplitude: 1, hz: 500, wave: 'sine', offset: 0 } });
    b = addPart(b, { type: 'speaker', x: 5, y: 2, rot: 90 });
    b = addWire(b, { x: 0, y: 2 }, { x: 5, y: 2 });
    b = addWire(b, { x: 0, y: 4 }, { x: 5, y: 4 });
    const markers = [{ label: 'GND', x: 0, y: 4 }, { label: 'OUT', x: 5, y: 2 }];
    const { netlist, markerNodes } = boardToNetlist(b, { markers, probes: [] });
    const el = netlist.elements.find((e) => e.id === b.parts[1].id);
    expect(el).toMatchObject({ kind: 'resistor', ohms: 8 });
    const sim = simulate(netlist, { duration: 0.01, dt: 1e-4 });
    const out = sim.voltages[markerNodes.OUT];
    const swing = (Math.max(...out) - Math.min(...out)) / 2;
    expect(Math.abs(swing - 8 / 8.1)).toBeLessThan((8 / 8.1) * 0.01);
  });
});
