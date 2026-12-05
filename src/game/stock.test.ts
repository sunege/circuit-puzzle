import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../board/model';
import { getStage } from '../stages';
import { applyClear, createInitialSave, enterStage } from './progress';
import type { SaveData, StageStars } from './progress';
import { addToHand, inHand, isInStock, removeFromHand, stockKeys } from './stock';

const ONE: StageStars = { clear: true, precision: false, cost: false };
const cleared = (...ids: number[]): SaveData => ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

describe('在庫', () => {
  it('初期の品物は最初から在庫にあり、ほかの値はない', () => {
    const s = createInitialSave();
    for (const k of ['battery:1.5', 'battery:9', 'resistor:1000', 'resistor:20000']) expect(isInStock(s, k), k).toBe(true);
    expect(isInStock(s, 'resistor:3000')).toBe(false);
    expect(isInStock(s, 'battery:5')).toBe(false);
    expect(isInStock(s, 'switch')).toBe(false);
  });

  it('入ったことのある面の debut は、クリア前でも在庫に入る', () => {
    const a = enterStage(createInitialSave(), getStage(3)).save;
    expect(isInStock(a, 'resistor:1800')).toBe(true);
    expect(isInStock(a, 'resistor:3000')).toBe(false);
  });

  it('種類の初登場の面をクリアすると、その種類の正しい値がすべて入る。不正なキー・値段のない種類は入らない', () => {
    expect(isInStock(cleared(1), 'resistor:3000')).toBe(false);
    const s = cleared(1, 2);
    expect(isInStock(s, 'resistor:3000')).toBe(true);
    expect(isInStock(s, 'resistor:1000000')).toBe(true);
    for (const k of ['resistor:1234', 'resistor', 'switch:1', 'capacitor:0.5', 'laser', 'acSource']) expect(isInStock(s, k), k).toBe(false);
    expect(isInStock(cleared(1), 'battery:5')).toBe(true);
  });

  it('インダクタは面 16、可変抵抗は面 11 をクリアするまで入らない', () => {
    const before = cleared(...Array.from({ length: 15 }, (_, i) => i + 1));
    expect(isInStock(before, 'inductor:0.1')).toBe(false);
    const after = applyClear(before, 16, ONE, EMPTY_BOARD).save;
    expect(isInStock(after, 'inductor:0.1')).toBe(true);
    expect(isInStock(after, 'inductor:0.5')).toBe(false);
    expect(isInStock(cleared(...Array.from({ length: 11 }, (_, i) => i + 1)), 'pot:10000')).toBe(true);
  });

  it('全開放は、値段のある種類の正しい値がすべて入る', () => {
    const on = { ...createInitialSave(), debugUnlockAll: true as const };
    expect(isInStock(on, 'resistor:3000')).toBe(true);
    expect(isInStock(on, 'nanotube')).toBe(false);
    expect(isInStock(on, 'acSource')).toBe(false);
  });

  it('実験室だけのコンデンサの値(1 nF)は、クリア済みでも全開放でも在庫に入らない', () => {
    expect(isInStock(cleared(1, 2, 3, 4, 5, 6), 'capacitor:1e-9')).toBe(false);
    expect(isInStock({ ...createInitialSave(), debugUnlockAll: true }, 'capacitor:1e-9')).toBe(false);
    expect(isInStock(cleared(1, 2, 3, 4, 5, 6), 'capacitor:0.0001')).toBe(true);
    expect(stockKeys({ ...createInitialSave(), debugUnlockAll: true }, 'capacitor')).not.toContain('capacitor:1e-9');
  });

  it('stockKeys は値の小さい順。値のない種類は 1 つ', () => {
    expect(stockKeys(createInitialSave(), 'resistor')).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000']);
    expect(stockKeys(createInitialSave(), 'diode')).toEqual([]);
    expect(stockKeys(cleared(1, 2, 3, 4, 5, 6, 7, 8), 'diode')).toEqual(['diode']);
    const s = cleared(1);
    expect(stockKeys(s, 'battery')).toEqual(['battery:1.5', 'battery:3', 'battery:5', 'battery:9']);
  });
});

describe('手持ち', () => {
  it('在庫から足す・しまう。すでにあれば同じ save、在庫にないキーは Error', () => {
    const s = cleared(1, 2);
    const a = addToHand(s, 'resistor:3000');
    expect(a.hand.at(-1)).toBe('resistor:3000');
    expect(inHand(a, 'resistor:3000')).toBe(true);
    expect(addToHand(a, 'resistor:3000')).toBe(a);
    expect(() => addToHand(s, 'diode')).toThrow(Error);
    const b = removeFromHand(a, 'resistor:3000');
    expect(inHand(b, 'resistor:3000')).toBe(false);
    expect(isInStock(b, 'resistor:3000')).toBe(true); // しまっても在庫は残る
    expect(removeFromHand(b, 'resistor:3000')).toBe(b);
  });

  it('enterStage は debut を末尾に足し、すでにあれば足さない', () => {
    const base = addToHand(cleared(1, 2), 'resistor:1800');
    const r = enterStage(base, getStage(3));
    expect(r.granted).toEqual({ 'resistor:1800': 2 });
    expect(r.save.hand.filter((k) => k === 'resistor:1800')).toHaveLength(1);
    expect(r.save.debutsGranted).toContain(3);
  });
});
