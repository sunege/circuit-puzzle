import { describe, expect, it } from 'vitest';
import { CATALOG, LAB_ONLY_TYPES, PART_TYPES } from '../board/catalog';
import { LAB_CAPACITOR_VALUES } from '../board/eseries';
import { addPart, EMPTY_BOARD, setPartParams, validateBoard } from '../board/model';
import type { BoardState } from '../board/model';
import { applyClear, createInitialSave, fitBoardToStock, labUnlockedTypes, placeableItemCount } from '../game/progress';
import { availabilityReason, placeCheck, trayItems, trayTypes } from '../ui/placement';
import { swapChoice } from '../ui/swapModel';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { LAB_DEFAULT_SOURCE, LAB_STAGE, labInitialBoard, migrateLabBoard } from './lab';
import { constraintsOf, typeLimitOf } from './types';

const clear = (save: ReturnType<typeof createInitialSave>, id: number) =>
  applyClear(save, id, { clear: true, precision: false, cost: false }, EMPTY_BOARD).save;

describe('labUnlockedTypes', () => {
  it('電池・実験室だけの種類と、置ける種類のすべてが CATALOG の順に出る', () => {
    const types = labUnlockedTypes();
    expect(types).toEqual(PART_TYPES.filter((t) => t === 'battery' || LAB_ONLY_TYPES.includes(t) || CATALOG[t].placeable));
    for (const t of ['battery', 'resistor', 'capacitor', 'inductor', 'opamp', 'acSource', 'ammeter', 'speaker', 'gateAnd'] as const) expect(types).toContain(t);
  });
});

describe('実験室は数と値の制限なし(T89)', () => {
  const save = clear(createInitialSave(), 6); // コンデンサの初登場の面。コンデンサは持っていない
  it('typeLimitOf・constraintsOf: 置ける種類は無制限、電流計は 2(T183)', () => {
    for (const t of ['battery', 'acSource', 'resistor', 'capacitor'] as const) expect(typeLimitOf(LAB_STAGE, t)).toBe(Infinity);
    expect(typeLimitOf(LAB_STAGE, 'ammeter')).toBe(2);
    expect(typeLimitOf(getStage(8), 'ammeter')).toBe(0);
    expect(constraintsOf(LAB_STAGE).limits.battery).toBe(Infinity);
  });
  it('手持ち 0 でもすべての種類が無制限で置ける', () => {
    expect(availabilityReason(save, LAB_STAGE, EMPTY_BOARD, 'capacitor:0.0001')).toBe('ok');
    expect(placeableItemCount(save, LAB_STAGE, EMPTY_BOARD, 'capacitor:0.001')).toBe(Infinity);
    expect(placeableItemCount(save, LAB_STAGE, EMPTY_BOARD, 'diode')).toBe(Infinity);
    expect(placeableItemCount(save, LAB_STAGE, EMPTY_BOARD, 'acSource')).toBe(Infinity);
  });
  it('トレイはすべての置ける種類。値は候補のすべて', () => {
    expect([...trayTypes(LAB_STAGE, save)].sort()).toEqual([...labUnlockedTypes(save)].sort()); // 並びは LAB_TRAY_ORDER
    expect(trayTypes(LAB_STAGE, save)).toEqual(expect.arrayContaining(['opamp', 'diode', 'transformer']));
    const caps = trayItems(save, LAB_STAGE, 'capacitor');
    expect(caps).toHaveLength(LAB_CAPACITOR_VALUES.length);
    expect([caps[0], caps[caps.length - 1]]).toEqual(['capacitor:1e-9', 'capacitor:0.001']);
    expect(trayItems(save, LAB_STAGE, 'battery')).toEqual(['battery:1.5', 'battery:3', 'battery:5', 'battery:9']);
    expect(trayItems(save, LAB_STAGE, 'acSource')).toEqual(['acSource']);
  });
  it('置く: コンデンサを何個でも。信号源は既定の params。実験室以外は変わらない', () => {
    let b: BoardState = EMPTY_BOARD;
    for (let i = 0; i < 4; i++) {
      const r = placeCheck(b, LAB_STAGE, 'capacitor:0.000001', 1, 1 + i * 2, save);
      expect(r.ok).toBe(true);
      if (r.ok) b = r.board;
    }
    const s = placeCheck(b, LAB_STAGE, 'acSource', 6, 1, save);
    expect(s.ok && s.board.parts[s.board.parts.length - 1].params).toEqual(LAB_DEFAULT_SOURCE);
    expect(placeCheck(EMPTY_BOARD, getStage(8), 'acSource', 1, 1, save).ok).toBe(false);
  });
  it('fitBoardToStock は何もしない。交換は買わずにそのまま', () => {
    const b = addPart(EMPTY_BOARD, { type: 'capacitor', x: 2, y: 2, value: 1e-4 });
    expect(fitBoardToStock(save, LAB_STAGE, b)).toBe(b);
    expect(swapChoice(save, LAB_STAGE, b, b.parts[0], 'capacitor:0.001')).toEqual({ kind: 'swap' });
  });
  it('電池 3 個・信号源 2 個の盤面が検証と評価を通る', () => {
    let b = labInitialBoard();
    b = addPart(b, { type: 'battery', x: 0, y: 2, rot: 90, value: 3 });
    b = addPart(b, { type: 'battery', x: 4, y: 2, rot: 90, value: 5 });
    b = addPart(b, { type: 'acSource', x: 8, y: 2, rot: 90, params: { wave: 'square', amplitude: 2, hz: 5 } });
    expect(validateBoard(b, constraintsOf(LAB_STAGE))).toEqual([]);
    expect(b.parts.filter((p) => p.type === 'battery')).toHaveLength(3);
    expect(b.parts.filter((p) => p.type === 'acSource')).toHaveLength(2);
    expect(evaluateBoard(LAB_STAGE, b).issues).toEqual([]);
  });
});

describe('migrateLabBoard・setPartParams(T89)', () => {
  const old: BoardState = {
    parts: [
      { id: 'b1', type: 'battery', x: 0, y: 8, rot: 90, value: 9, fixed: true },
      { id: 'v1', type: 'acSource', x: 3, y: 10, rot: 90, fixed: true, params: LAB_DEFAULT_SOURCE },
      { id: 'p1', type: 'resistor', x: 5, y: 3, rot: 0, value: 1000 },
    ],
    wires: [],
  };
  it('固定を外し、v1 の params を古い source にする', () => {
    const src = { wave: 'square' as const, amplitude: 9, hz: 2 };
    const b = migrateLabBoard(old, src);
    expect(b.parts.every((p) => !p.fixed && !('fixed' in p))).toBe(true);
    expect(b.parts[1].params).toEqual(src);
    expect(b.parts[0].value).toBe(9);
    expect(migrateLabBoard(old).parts[1].params).toEqual(LAB_DEFAULT_SOURCE);
  });
  it('移したあとの盤面はそのまま', () => {
    const moved = migrateLabBoard(old);
    expect(migrateLabBoard(moved)).toBe(moved);
  });
  it('setPartParams: 信号源だけ、同じ値なら同じ盤面', () => {
    const b = labInitialBoard();
    const next = setPartParams(b, 'p2', { wave: 'triangle', amplitude: 1, hz: 10 });
    expect(next.parts[1].params).toEqual({ wave: 'triangle', amplitude: 1, hz: 10 });
    expect(setPartParams(next, 'p2', { wave: 'triangle', amplitude: 1, hz: 10 })).toBe(next);
    expect(setPartParams(b, 'p1', { amplitude: 1, hz: 1 })).toBe(b);
    expect(setPartParams(old, 'v1', { amplitude: 1, hz: 1 })).toBe(old); // 固定部品は変えない
  });
});
