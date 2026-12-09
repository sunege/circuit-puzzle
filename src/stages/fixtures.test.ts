import { describe, expect, it } from 'vitest';
import { clearBoard, EMPTY_BOARD, addPart, addWire, movePart, normalizeWires, removeWire, rotatePart, terminalPositions, withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { openSlots } from '../board/slots';
import { createInitialSave, saveStageBoard } from '../game/progress';
import { parseSave } from '../game/save';
import { CELL } from '../ui/board/geometry';
import { pickTarget } from '../ui/hit';
import { hitWire } from '../ui/wiring';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { getTarget } from './target';
import { withStageFixtures } from './types';
import type { SlotDef, StageDef } from './types';
import { validateStage } from './validate';
import stage02 from './data/stage02.json';

/** 面 2 の想定解の配線をすべて固定の配線にした、テスト用の面(部品は想定解のまま)。 */
function fixedWireStage(): StageDef {
  const base = getStage(2);
  const fixedWires: Wire[] = base.reference.wires.map((w, i) => ({ id: `fw${i + 1}`, from: w.from, to: w.to, fixed: true }));
  return { ...base, fixedWires, reference: { parts: base.reference.parts, wires: [] } };
}

const raw = (extra: Record<string, unknown>): unknown => ({ ...JSON.parse(JSON.stringify(stage02)), ...extra });
const p = (x: number, y: number): { x: number; y: number } => ({ x, y });

describe('固定の配線(T74)', () => {
  it('withFixedParts / withStageFixtures: 足りない固定の配線を足し、二重にしない', () => {
    const stage = fixedWireStage();
    const once = withStageFixtures(stage, EMPTY_BOARD);
    expect(once.wires.map((w) => w.id)).toEqual(stage.fixedWires?.map((w) => w.id));
    expect(once.wires.every((w) => w.fixed)).toBe(true);
    expect(withStageFixtures(stage, once)).toBe(once);
  });

  it('ネットリストでつながり、固定の配線だけで想定解と同じ結果になる', () => {
    const stage = fixedWireStage();
    const ev = evaluateBoard(stage, { parts: stage.reference.parts, wires: [] });
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    expect(getTarget(stage).samples.length).toBeGreaterThan(0);
  });

  it('clearBoard は固定の配線を残す。removeWire は固定の配線を消さない', () => {
    const stage = fixedWireStage();
    let board = withStageFixtures(stage, EMPTY_BOARD);
    board = addWire(board, p(0, 0), p(2, 0));
    const cleared = clearBoard(board);
    expect(cleared.wires.map((w) => w.id)).toEqual(stage.fixedWires?.map((w) => w.id));
    const fw = stage.fixedWires?.[0].id ?? '';
    expect(removeWire(board, fw)).toBe(board);
  });

  it('normalizeWires は固定の配線を消さない(重複でも)', () => {
    const dup: BoardState = {
      parts: [],
      wires: [
        { id: 'fw1', from: p(1, 1), to: p(3, 1), fixed: true },
        { id: 'w1', from: p(3, 1), to: p(1, 1) },
        { id: 'fw2', from: p(2, 2), to: p(2, 2), fixed: true },
      ],
    };
    expect(normalizeWires(dup)).toBe(dup);
  });

  it('部品を動かす・回すとき、配線は動かない(部品だけが離れる)', () => {
    let board: BoardState = { parts: [], wires: [] };
    board = addPart(board, { type: 'resistor', x: 2, y: 2 });
    const [t0] = terminalPositions(board.parts[0]);
    board = { ...board, wires: [{ id: 'fw1', from: t0, to: p(t0.x, t0.y - 1), fixed: true }, { id: 'w1', from: t0, to: p(t0.x, t0.y + 1) }] };
    const moved = movePart(board, board.parts[0].id, 5, 5);
    expect(moved.wires[0]).toEqual(board.wires[0]);
    expect(moved.wires[1]).toEqual(board.wires[1]); // 通常の配線もついてこない(T203)
    const rotated = rotatePart(board, board.parts[0].id);
    expect(rotated.wires[0]).toEqual(board.wires[0]);
  });

  it('pickTarget は固定の配線を選ばない。端点・途中の点からは配線を引き始められる', () => {
    const board: BoardState = { parts: [], wires: [{ id: 'fw1', from: p(1, 1), to: p(5, 1), fixed: true }] };
    const none = { selectedId: null, armed: false };
    expect(hitWire(board, 3 * CELL, 1 * CELL, 1)).toBeNull();
    expect(pickTarget(board, [], 2.5 * CELL, 1 * CELL, 4, none)).toEqual({ kind: 'none' }); // 点から離れた線の上
    expect(pickTarget(board, [], 3 * CELL, 1 * CELL, 1, none)).toEqual({ kind: 'point', point: p(3, 1) }); // 途中の点
    expect(pickTarget(board, [], 1 * CELL, 1 * CELL, 1, none)).toEqual({ kind: 'point', point: p(1, 1) }); // 端点
    const withOwn = addWire(board, p(1, 3), p(5, 3));
    expect(pickTarget(withOwn, [], 2.5 * CELL, 3 * CELL, 1, none).kind).toBe('wire');
  });

  it('セーブの往復で固定の配線が二重にならない', () => {
    const stage = fixedWireStage();
    const board = addWire(withStageFixtures(stage, EMPTY_BOARD), p(0, 0), p(2, 0));
    const save = saveStageBoard(createInitialSave(), stage.id, board);
    const loaded = parseSave(JSON.parse(JSON.stringify(save)));
    if (!loaded) throw new Error('読めない');
    const last = loaded.stages[stage.id]?.lastBoard;
    expect(last?.wires.some((w) => w.fixed)).toBe(false);
    expect(last?.wires.length).toBe(1);
    const again = withStageFixtures(stage, last ?? EMPTY_BOARD);
    expect(again.wires.length).toBe((stage.fixedWires?.length ?? 0) + 1);
    expect(withFixedParts(stage.fixedParts, again, stage.fixedWires)).toBe(again);
  });
});

describe('固定の配線・置き場所の検証(validateStage)', () => {
  const bat = stage02.fixedParts[0];
  it('正しい固定の配線と置き場所は通る', () => {
    const s = validateStage(raw({ fixedWires: [{ id: 'fw1', from: p(1, 1), to: p(3, 1) }], slots: [{ type: 'resistor', x: 1, y: 3, rot: 0 }] }));
    expect(s.fixedWires?.[0]).toEqual({ id: 'fw1', from: p(1, 1), to: p(3, 1), fixed: true });
    expect(s.slots).toEqual([{ type: 'resistor', x: 1, y: 3, rot: 0 }]);
  });

  it.each([
    ['ボードの外', { fixedWires: [{ id: 'fw1', from: p(1, 1), to: p(20, 1) }] }, 'ボードの外'],
    ['長さ 0', { fixedWires: [{ id: 'fw1', from: p(1, 1), to: p(1, 1) }] }, '長さが 0'],
    ['重複', { fixedWires: [{ id: 'fw1', from: p(1, 1), to: p(3, 1) }, { id: 'fw2', from: p(3, 1), to: p(1, 1) }] }, '重なって'],
    ['id の形', { fixedWires: [{ id: 'w1', from: p(1, 1), to: p(3, 1) }] }, 'fw1'],
    ['部品の本体', { fixedWires: [{ id: 'fw1', from: p(bat.x, bat.y - 3), to: p(bat.x, bat.y + 3) }] }, '本体'],
    ['想定解と同じ 2 点', { fixedWires: [{ id: 'fw1', from: stage02.reference.wires[0].from, to: stage02.reference.wires[0].to }] }, 'reference.wires'],
    ['置けない種類', { slots: [{ type: 'acSource', x: 1, y: 3, rot: 0 }] }, '置ける種類'],
    ['置き場所がボードの外', { slots: [{ type: 'resistor', x: 12, y: 3, rot: 0 }] }, 'ボードの外'],
    ['置き場所が固定部品と重なる', { slots: [{ type: 'resistor', x: bat.x, y: bat.y, rot: bat.rot }] }, '重なって'],
  ])('%s は不正', (_name, extra, msg) => {
    expect(() => validateStage(raw(extra))).toThrow(msg);
  });
});

describe('置き場所の印(T74)', () => {
  const slot: SlotDef = { type: 'resistor', x: 1, y: 1, rot: 0 };
  it('部品が置かれると印は消える(同じ位置・本体が重なる位置・同じ種類だけ)', () => {
    expect(openSlots([slot], EMPTY_BOARD)).toEqual([slot]);
    expect(openSlots([slot], addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1 }))).toEqual([]);
    expect(openSlots([slot], addPart(EMPTY_BOARD, { type: 'resistor', x: 3, y: 1, rot: 180 }))).toEqual([]); // 本体が重なる
    expect(openSlots([slot], addPart(EMPTY_BOARD, { type: 'capacitor', x: 1, y: 1 }))).toEqual([slot]);
    expect(openSlots([slot], addPart(EMPTY_BOARD, { type: 'resistor', x: 6, y: 6 }))).toEqual([slot]);
    expect(openSlots(undefined, EMPTY_BOARD)).toEqual([]);
  });
});
