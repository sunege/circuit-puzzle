import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../board/model';
import { getStage } from '../stages';
import { applyClear, createInitialSave, enterStage } from './progress';
import type { SaveData, StageStars } from './progress';
import { addFavorite, isFavorite, isInStock, stockKeys, toggleFavorite } from './stock';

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

describe('★ お気に入り', () => {
  it('toggleFavorite で付け外しできる。在庫は見ない。読めないキーは同じ save', () => {
    const s = cleared(1, 2);
    const a = toggleFavorite(s, 'resistor:3000');
    expect(a.favorites.at(-1)).toBe('resistor:3000');
    expect(isFavorite(a, 'resistor:3000')).toBe(true);
    const b = toggleFavorite(a, 'resistor:3000');
    expect(isFavorite(b, 'resistor:3000')).toBe(false);
    expect(isInStock(b, 'resistor:3000')).toBe(true); // 外しても在庫は残る
    expect(toggleFavorite(s, 'laser')).toBe(s);
    expect(toggleFavorite(s, 'resistor:1234')).toBe(s);
    expect(isFavorite(toggleFavorite(s, 'diode'), 'diode')).toBe(true); // 在庫になくても付く
    expect(addFavorite(a, 'resistor:3000')).toBe(a);
  });

  it('enterStage は debut を末尾に足し、すでにあれば足さない', () => {
    const base = addFavorite(cleared(1, 2), 'resistor:1800');
    const r = enterStage(base, getStage(3));
    expect(r.granted).toEqual({ 'resistor:1800': 2 });
    expect(r.save.favorites.filter((k) => k === 'resistor:1800')).toHaveLength(1);
    expect(r.save.debutsGranted).toContain(3);
  });
});
