import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, validateBoard, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave, fitBoardToInventory, placeableItemCount } from '../game/progress';
import type { SaveData } from '../game/progress';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { constraintsOf, isFreeStage, typeLimitOf } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';
import stage02 from './data/stage02.json';

/** テスト用の自由な面: 面 2(電池 9 V は固定部品)から limits を外したもの。 */
function freeStage(): StageDef {
  const s: StageDef = { ...getStage(2) };
  delete s.limits;
  return s;
}

/** 抵抗を n 本、縦に並べた盤面。 */
function resistors(n: number, value = 1000): BoardState {
  let board = EMPTY_BOARD;
  for (let i = 0; i < n; i++) board = addPart(board, { type: 'resistor', x: 1 + 3 * (i % 3), y: 1 + Math.floor(i / 3), value });
  return board;
}

const rich: SaveData = { ...createInitialSave(), inventory: { 'resistor:1000': 20, 'battery:9': 3 } };

describe('自由な面(T50)', () => {
  it('limits を省いた面だけが自由な面', () => {
    expect(isFreeStage(freeStage())).toBe(true);
    expect(isFreeStage(getStage(2))).toBe(false);
  });

  it('上限: 電池は 0、ほかの置ける種類は無制限、置けない種類は 0', () => {
    const stage = freeStage();
    expect(typeLimitOf(stage, 'battery')).toBe(0);
    expect(typeLimitOf(stage, 'resistor')).toBe(Infinity);
    expect(typeLimitOf(stage, 'opamp')).toBe(Infinity);
    expect(typeLimitOf(stage, 'acSource')).toBe(0);
    expect(typeLimitOf(stage, 'ammeter')).toBe(0);
    const { limits } = constraintsOf(stage);
    expect(limits.battery).toBe(0);
    expect(limits.capacitor).toBe(Infinity);
    // limits がある面は今のまま(書いていない種類は 0)
    expect(typeLimitOf(getStage(2), 'capacitor')).toBe(0);
    expect(typeLimitOf(getStage(2), 'resistor')).toBe(2);
  });

  it('抵抗は何本でも置ける(手持ちの分だけ)', () => {
    const stage = freeStage();
    const board = resistors(9);
    expect(validateBoard(board, constraintsOf(stage))).toEqual([]);
    expect(placeableItemCount(rich, stage, board, 'resistor:1000')).toBe(11);
    expect(fitBoardToInventory(rich, stage, board)).toBe(board);
  });

  it('電池は置けず、validateBoard が電池を弾く', () => {
    const stage = freeStage();
    expect(placeableItemCount(rich, stage, EMPTY_BOARD, 'battery:9')).toBe(0);
    const withBattery = addPart(resistors(2), { type: 'battery', x: 1, y: 6, value: 9 });
    const issues = validateBoard(withBattery, constraintsOf(stage));
    expect(issues.some((m) => m.includes('電池'))).toBe(true);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, withBattery));
    expect(ev.judge).toBeNull();
    // 前回の盤面からは電池だけ外す(抵抗は残す)
    const fitted = fitBoardToInventory(rich, stage, withBattery);
    expect(fitted.parts.map((p) => p.type)).toEqual(['resistor', 'resistor']);
  });

  it('固定部品の電池は数えない(想定解で合格できる)', () => {
    const stage = freeStage();
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
  });

  it('validateStage は limits のない定義を自由な面として読む', () => {
    const raw = JSON.parse(JSON.stringify(stage02)) as Record<string, unknown>;
    delete raw.limits;
    const stage = validateStage(raw);
    expect(stage.limits).toBeUndefined();
    expect(isFreeStage(stage)).toBe(true);
  });
});
