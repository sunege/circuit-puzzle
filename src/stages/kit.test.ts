import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, validateBoard, withFixedParts } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { kitStage54 } from './kitFixture';
import { kitLines, kitSpacingProblem, kitTypeKeys } from './kit';
import { constraintsOf, isKitStage, typeLimitOf } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';

describe('validateStage の kit', () => {
  it('想定解 + おまけの部品セットを読める', () => {
    const s = kitStage54();
    expect(isKitStage(s)).toBe(true);
    expect(s.kit?.['resistor:470']).toBe(2);
    expect(s.kit?.npn).toBe(1);
  });
  it('limits と同時に書けない', () => {
    const raw = { ...structuredClone(getStage(54)), kit: { npn: 1 }, limits: { npn: 1 } };
    expect(() => validateStage(raw)).toThrow(/kit/);
  });
  it('正でない個数・不正なキー・空を拒否する', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    expect(() => validateStage({ ...base, kit: { npn: 0 } })).toThrow();
    expect(() => validateStage({ ...base, kit: { 'resistor:1234567': 1 } })).toThrow();
    expect(() => validateStage({ ...base, kit: {} })).toThrow();
  });
  it('lab・custom・lesson とは同時に書けない', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    expect(() => validateStage({ ...base, kit: { npn: 1 }, custom: true })).toThrow();
    expect(() => validateStage({ ...base, kit: { npn: 1 }, lab: true })).toThrow();
    expect(() => validateStage({ ...base, id: 801, kit: { npn: 1 }, lesson: true })).toThrow();
  });
  it('想定解が部品セットに収まらないと拒否する', () => {
    const base = structuredClone(getStage(54)) as unknown as Record<string, unknown>;
    delete base.limits;
    delete base.allowedValues;
    expect(() => validateStage({ ...base, kit: { npn: 1, 'resistor:470': 1 } })).toThrow(/想定解が部品セットに収まりません/);
  });
});

describe('typeLimitOf・constraintsOf・validateBoard', () => {
  const s = kitStage54();
  it('種類の上限は部品セットの合計(なければ 0)', () => {
    expect(typeLimitOf(s, 'resistor')).toBe(6); // 470×2・4.7k・10k・39k・1k
    expect(typeLimitOf(s, 'capacitor')).toBe(4);
    expect(typeLimitOf(s, 'npn')).toBe(1);
    expect(typeLimitOf(s, 'diode')).toBe(0);
  });
  it('constraintsOf: limits・allowedValues は部品セットから、kit も入る', () => {
    const c = constraintsOf(s);
    expect(c.limits.resistor).toBe(6);
    expect(c.allowedValues?.capacitor).toEqual([1e-6, 1e-5, 1e-4]);
    expect(c.kit?.['resistor:1000']).toBe(1);
  });
  it('validateBoard: 品物ごとの個数を超えると問題になる', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
    expect(validateBoard(b, constraintsOf(s))).toEqual([]);
    b = addPart(b, { type: 'resistor', x: 1, y: 3, value: 1000 });
    expect(validateBoard(b, constraintsOf(s)).join()).toContain('抵抗 1 kΩ は部品セットに 1 個までです(いま 2 個)');
  });
  it('部品セットの面の想定解は合格する', () => {
    const board = withFixedParts(s.fixedParts, s.reference, s.fixedWires);
    const ev = evaluateBoard(s, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
  });
});

describe('kitSpacingProblem・kitLines', () => {
  it('10 kΩ と 4.7 kΩ は通り、10 kΩ と 6.8 kΩ は問題になる', () => {
    expect(kitSpacingProblem({ 'resistor:10000': 1, 'resistor:4700': 1 })).toBeNull();
    expect(kitSpacingProblem({ 'resistor:10000': 1, 'resistor:6800': 1 })).toContain('6.8 kΩ');
  });
  it('ちょうど 2 倍は通る。電池・可変抵抗は見ない', () => {
    expect(kitSpacingProblem({ 'resistor:1000': 1, 'resistor:2000': 1, 'battery:1.5': 1, 'battery:3': 1 })).toBeNull();
    expect(kitSpacingProblem({ 'capacitor:0.000001': 1, 'capacitor:0.00001': 1, 'inductor:0.001': 1, 'inductor:0.0015': 1 })).toContain('インダクタ');
  });
  it('kitLines は種類の並び・値の小さい順で「抵抗 10 kΩ × 2」', () => {
    expect(kitLines({ kit: { npn: 1, 'resistor:10000': 2, 'resistor:1000': 1 } })).toEqual(['抵抗 1 kΩ × 1', '抵抗 10 kΩ × 2', 'トランジスタ × 1']);
    expect(kitTypeKeys({ 'resistor:10000': 2, 'resistor:1000': 1 }, 'resistor')).toEqual(['resistor:1000', 'resistor:10000']);
    expect(kitLines({})).toEqual([]);
  });
});
