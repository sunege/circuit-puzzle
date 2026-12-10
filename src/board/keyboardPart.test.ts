// 鍵盤の部品(T283): 端子・本体・回転・重なり・ネットリスト・電流・電位・名前札・回路ファイル・置ける場所。
import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import { burnedParts, partIdOf } from '../stages/burn';
import { PART_DEBUT_STAGE, PRICES } from '../game/economy';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { parseBoard } from '../game/save';
import { parseLabFile, stringifyLabFile, toLabFile } from '../game/labFile';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE, labDtFor, labSourceHzMax } from '../stages/lab';
import { getStage } from '../stages';
import { typeLimitOf } from '../stages/types';
import { partLabelText } from '../ui/board/labels';
import { placeCheck, trayTypes } from '../ui/placement';
import { CATALOG, LAB_ONLY_TYPES } from './catalog';
import { DEFAULT_KEYBOARD_PARAMS, KEY_NOTES, keyNoteOf } from './keyboard';
import { placementConflict } from './layout';
import { addPart, addWire, bodyPositions, rotatePart, setPartParams, terminalPositions, type BoardState } from './model';
import { boardToNetlist } from './netlist';
import { definedNodes } from './potential';
import { partTerminalCurrents } from './wireFlow';

const EMPTY: BoardState = { parts: [], wires: [] };
const pts = (ps: { x: number; y: number }[]): string[] => ps.map((p) => `${p.x},${p.y}`);

/** 鍵盤は (4,3): com (4,3)・out (7,2)・gate (7,4)。out と gate を 1 kΩ で GND へ。com も GND。 */
function keyBoard(params = { wave: 'square' as const, amplitude: 5, hz: 1000 }) {
  let b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 3, rot: 0, params });
  b = addPart(b, { type: 'resistor', x: 10, y: 2, rot: 0, value: 1000 }); // a (10,2) b (12,2)
  b = addPart(b, { type: 'resistor', x: 10, y: 4, rot: 0, value: 1000 }); // a (10,4) b (12,4)
  b = addWire(b, { x: 7, y: 2 }, { x: 10, y: 2 });
  b = addWire(b, { x: 7, y: 4 }, { x: 10, y: 4 });
  const markers = [
    { label: 'GND', x: 4, y: 3 },
    { label: 'GND', x: 12, y: 2 },
    { label: 'GND', x: 12, y: 4 },
    { label: 'OUT1', x: 7, y: 2 },
    { label: 'OUT2', x: 7, y: 4 },
  ];
  const probes = [
    { kind: 'voltage' as const, marker: 'OUT1', label: 'OUT1' },
    { kind: 'voltage' as const, marker: 'OUT2', label: 'OUT2' },
  ];
  return { board: b, markers, probes };
}

describe('鍵盤の形(T283)', () => {
  it('端子は com (0,0)・out (3,−1)・gate (3,1)、本体は乗算器と同じ 4 点', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 5, params: { ...DEFAULT_KEYBOARD_PARAMS } });
    const part = b.parts[0];
    expect(CATALOG.keyboard).toMatchObject({ label: '鍵盤', valueKind: null, placeable: false });
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['com', 'out', 'gate']);
    expect(pts(terminalPositions(part))).toEqual(['4,5', '7,4', '7,6']);
    const mul = addPart(EMPTY, { type: 'multiplier', x: 4, y: 5 }).parts[0];
    expect(pts(bodyPositions(part))).toEqual(pts(bodyPositions(mul)));
  });

  it('4 方向の回転: (dx, dy) → (−dy, dx)', () => {
    const expected: Record<number, string[]> = {
      0: ['4,5', '7,4', '7,6'],
      90: ['4,5', '5,8', '3,8'],
      180: ['4,5', '1,6', '1,4'],
      270: ['4,5', '3,2', '5,2'],
    };
    for (const rot of [0, 90, 180, 270] as const) {
      expect(pts(terminalPositions({ type: 'keyboard', x: 4, y: 5, rot })), `${rot}°`).toEqual(expected[rot]);
    }
    let b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 5, params: { ...DEFAULT_KEYBOARD_PARAMS } });
    for (let i = 0; i < 4; i++) b = rotatePart(b, b.parts[0].id);
    expect(b.parts[0]).toMatchObject({ x: 4, y: 5, rot: 0 });
  });

  it('placementConflict: 本体に重なる部品は置けない', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 5, params: { ...DEFAULT_KEYBOARD_PARAMS } });
    const onBody = addPart(b, { type: 'resistor', x: 5, y: 5, rot: 0 });
    expect(placementConflict(onBody, onBody.parts[1], onBody.parts[1].id)).not.toBeNull();
  });
});

describe('鍵盤のネットリスト・電流・電位(T283)', () => {
  it('音は 1000 Hz の方形波(ステップ 0〜49 が約 +5 V、50〜99 が約 −5 V)、ゲートは 0.006 s まで 8.1818 V、そのあと 0 V', () => {
    const { board, markers, probes } = keyBoard();
    const { netlist, markerNodes } = boardToNetlist(board, { markers, probes, durationS: 0.01 });
    const el = netlist.elements.find((e) => e.kind === 'keyboard');
    expect(el).toMatchObject({ kind: 'keyboard', wave: 'square', amplitude: 5, hz: 1000 });
    if (el?.kind !== 'keyboard') return;
    expect(el.com).toBe(0);
    expect(el.notes).toEqual([
      { t: 0, hz: 1000 },
      { t: 0.006, hz: null },
    ]);
    const sim = simulate(netlist, { duration: 0.01, dt: 1e-5 });
    const out = sim.voltages[markerNodes.OUT1];
    const gate = sim.voltages[markerNodes.OUT2];
    for (let n = 0; n < 50; n++) expect(out[n], `out ${n}`).toBeCloseTo(4.9995, 3);
    for (let n = 50; n < 100; n++) expect(out[n], `out ${n}`).toBeCloseTo(-4.9995, 3);
    for (const n of [0, 100, 599]) expect(gate[n], `gate ${n}`).toBeCloseTo(8.1818, 3);
    for (const n of [601, 700, 999]) expect(Math.abs(gate[n]), `gate ${n}`).toBeLessThan(1e-9);
  });

  it('観測時間がなければ押しっぱなし', () => {
    const { board, markers, probes } = keyBoard();
    const { netlist } = boardToNetlist(board, { markers, probes });
    const el = netlist.elements.find((e) => e.kind === 'keyboard');
    expect(el?.kind === 'keyboard' && el.notes).toEqual([{ t: 0, hz: 1000 }]);
  });

  it('partTerminalCurrents: out は <id>:out、gate は <id>:gate、com は 2 つの和の逆向き', () => {
    const { board, markers, probes } = keyBoard();
    const { netlist } = boardToNetlist(board, { markers, probes, durationS: 0.01 });
    const sim = simulate(netlist, { duration: 0.01, dt: 1e-5 });
    const part = board.parts[0];
    const n = 10;
    const io = sim.currents[`${part.id}:out`][n];
    const ig = sim.currents[`${part.id}:gate`][n];
    expect(Math.abs(io)).toBeGreaterThan(1e-3);
    expect(Math.abs(ig)).toBeGreaterThan(1e-3);
    const [com, out, gate] = partTerminalCurrents(part, sim, n);
    expect(out).toBeCloseTo(-io, 12);
    expect(gate).toBeCloseTo(-ig, 12);
    expect(com).toBeCloseTo(io + ig, 12);
    expect(com + out + gate).toBeCloseTo(0, 12);
  });

  it('definedNodes: out・gate は com に対して決まる', () => {
    const { board, markers, probes } = keyBoard();
    const r = boardToNetlist(board, { markers, probes, durationS: 0.01 });
    const d = definedNodes(r.netlist, 0);
    expect(d[r.markerNodes.OUT1]).toBe(true);
    expect(d[r.markerNodes.OUT2]).toBe(true);
  });

  it('焼けない(出力を 1 Ω で GND へつないでも鍵盤は焼けない)', () => {
    let b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 3, rot: 0, params: { wave: 'square', amplitude: 5, hz: 100 } });
    b = addPart(b, { type: 'resistor', x: 10, y: 2, rot: 0, value: 10 });
    b = addWire(b, { x: 7, y: 2 }, { x: 10, y: 2 });
    const markers = [
      { label: 'GND', x: 4, y: 3 },
      { label: 'GND', x: 12, y: 2 },
    ];
    const { netlist } = boardToNetlist(b, { markers, probes: [], durationS: 0.1 });
    const sim = simulate(netlist, { duration: 0.1, dt: 1e-4 });
    expect(burnedParts(netlist, sim, 1e-4, partIdOf).filter((x) => x.partId === b.parts[0].id)).toEqual([]);
  });
});

describe('鍵盤の名前札・設定・音名(T283)', () => {
  it('名前札は「鍵盤 のこぎり波」。波の形に合わせて変わる', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 3, params: { ...DEFAULT_KEYBOARD_PARAMS } });
    const part = b.parts[0];
    expect(part.params).toEqual({ wave: 'saw', amplitude: 5, hz: 440 });
    expect(partLabelText(part)).toBe('鍵盤 のこぎり波');
    const sine = setPartParams(b, part.id, { wave: 'sine', amplitude: 5, hz: 440 });
    expect(partLabelText(sine.parts[0])).toBe('鍵盤 正弦波');
    expect(partLabelText(setPartParams(b, part.id, { wave: 'square', amplitude: 5, hz: 440 }).parts[0])).toBe('鍵盤 方形波');
    expect(partLabelText(setPartParams(b, part.id, { wave: 'triangle', amplitude: 5, hz: 440 }).parts[0])).toBe('鍵盤 三角波');
    expect(setPartParams(b, part.id, { ...DEFAULT_KEYBOARD_PARAMS })).toBe(b); // 同じ設定なら元の盤面
  });

  it('測定で押す音: C3〜C6 の白鍵 22 個、A4 = 440 Hz、C4 ≈ 261.63 Hz', () => {
    expect(KEY_NOTES).toHaveLength(22);
    expect(KEY_NOTES[0].name).toBe('ド C3');
    expect(KEY_NOTES[21].name).toBe('ド C6');
    expect(KEY_NOTES.find((n) => n.name === 'ラ A4')?.hz).toBeCloseTo(440, 9);
    expect(KEY_NOTES.find((n) => n.name === 'ド C4')?.hz).toBeCloseTo(261.6256, 3);
    expect(keyNoteOf(440)?.name).toBe('ラ A4');
    expect(keyNoteOf(1000)).toBeNull();
  });

  it('観測の刻みは鍵盤の hz も見る(信号源と同じに細かくする)', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 4, y: 3, params: { wave: 'square', amplitude: 5, hz: 1000 } });
    expect(labSourceHzMax(b)).toBe(1000);
    expect(labDtFor(0.5, b)).toBeCloseTo(1 / 40000, 12);
  });
});

describe('鍵盤を置ける場所(T283)', () => {
  const save: SaveData = { ...createInitialSave(), goods: ['kit-synth'] }; // キットを持っている(持たないときは T286 の stages/kitSamples.test.ts)
  it('実験室のトレイに出て 1 個だけ置ける。置くと既定の params が付く', () => {
    expect(LAB_ONLY_TYPES).toContain('keyboard');
    expect(typeLimitOf(LAB_STAGE, 'keyboard')).toBe(1);
    expect(trayTypes(LAB_STAGE)).toContain('keyboard');
    const r = placeCheck(EMPTY, LAB_STAGE, 'keyboard', 4, 3, save);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.board.parts[0].params).toEqual({ wave: 'saw', amplitude: 5, hz: 440 });
    expect(placeCheck(r.board, LAB_STAGE, 'keyboard', 4, 9, save).ok).toBe(false);
  });

  it('パズルの面・自由な面のトレイには出ず、置けない', () => {
    for (const id of [8, 40, 80, 109]) {
      const stage = getStage(id);
      expect(typeLimitOf(stage, 'keyboard'), `面 id ${id}`).toBe(0);
      expect(trayTypes(stage, save), `面 id ${id}`).not.toContain('keyboard');
      expect(placeCheck(EMPTY, stage, 'keyboard', 4, 3, save).ok).toBe(false);
    }
  });

  it('値段も初登場の面もない(ショップに並ばない)', () => {
    expect('keyboard' in PRICES).toBe(false);
    expect('keyboard' in PART_DEBUT_STAGE).toBe(false);
  });
});

describe('鍵盤の回路ファイル(T283)', () => {
  it('波の形 saw と回転を含む盤面が読み書きできる', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 2, y: 3, rot: 90, params: { wave: 'saw', amplitude: 5, hz: 261.6255653005986 } });
    const parsed = parseLabFile(stringifyLabFile(toLabFile('シンセ', DEFAULT_LAB_SETTINGS, b)));
    expect('file' in parsed).toBe(true);
    if (!('file' in parsed)) return;
    expect(parsed.file.board.parts[0]).toMatchObject({ type: 'keyboard', x: 2, y: 3, rot: 90 });
    expect(parsed.file.board.parts[0].params).toMatchObject({ wave: 'saw', amplitude: 5 });
    expect(parsed.file.board.parts[0].params?.hz).toBeCloseTo(261.6256, 3);
  });
});

describe('鍵盤のセーブ(T283)', () => {
  it('parseBoard が wave: saw の params を読む(JSON を通しても変わらない)', () => {
    const b = addPart(EMPTY, { type: 'keyboard', x: 2, y: 3, rot: 180, params: { wave: 'saw', amplitude: 5, hz: 440 } });
    expect(parseBoard(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
});
