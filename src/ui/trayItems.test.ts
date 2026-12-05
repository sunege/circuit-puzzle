import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { createInitialSave, enterStage } from '../game/progress';
import type { SaveData } from '../game/progress';
import { LAB_STAGE } from '../stages/lab';
import { getStage } from '../stages';
import { isTrayItem, swapOptions, trayItems, valuesFixedByStage } from './trayItems';

const stage2 = getStage(2);
const stage8 = getStage(8);
const save = createInitialSave();

describe('trayItems(トレイに並べる品物)', () => {
  it('allowedValues のない面は手持ちの品物だけを、値の小さい順に', () => {
    expect(trayItems(save, stage2, 'resistor')).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000']);
    const s: SaveData = { ...save, hand: ['resistor:20000', 'resistor:1000'] };
    expect(trayItems(s, stage2, 'resistor')).toEqual(['resistor:1000', 'resistor:20000']);
    expect(trayItems({ ...save, hand: [] }, stage2, 'resistor')).toEqual([]);
  });
  it('allowedValues のある種類は、手持ちではなく「使える値 ∩ 在庫」(面 3 は 1.8 kΩ だけ)', () => {
    const s = enterStage(save, getStage(3)).save;
    expect(trayItems(s, getStage(3), 'resistor')).toEqual(['resistor:1800']);
    expect(trayItems({ ...s, hand: [] }, getStage(3), 'resistor')).toEqual(['resistor:1800']); // 手持ちが空でも並ぶ
    expect(trayItems(save, getStage(3), 'resistor')).toEqual([]); // 1.8 kΩ はまだ在庫にない
  });
  it('値のない種類は手持ちにあれば type だけ', () => {
    const s = { ...save, hand: [...save.hand, 'switch'] };
    expect(trayItems(s, stage2, 'switch')).toEqual(['switch']);
    expect(trayItems(s, stage2, 'diode')).toEqual([]);
  });
  it('実験室は手持ちによらず値の候補のすべて', () => {
    expect(trayItems({ ...save, hand: [] }, LAB_STAGE, 'battery')).toEqual(['battery:1.5', 'battery:3', 'battery:5', 'battery:9']);
  });
});

describe('isTrayItem / valuesFixedByStage', () => {
  it('手持ち・使える値 ∩ 在庫・実験室で決まる', () => {
    expect(valuesFixedByStage(stage2, 'resistor')).toBe(false);
    expect(valuesFixedByStage(getStage(3), 'resistor')).toBe(true);
    expect(isTrayItem({ ...save, hand: [] }, stage2, 'resistor:1000')).toBe(false);
    expect(isTrayItem(save, stage2, 'resistor:1000')).toBe(true);
    expect(isTrayItem(save, LAB_STAGE, 'resistor:3300')).toBe(true);
  });
});

describe('swapOptions', () => {
  it('同じ種類の手持ちの別の値を、値の小さい順に(盤に置いた分は引かない)', () => {
    const b = addPart(addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 20000 }), { type: 'resistor', x: 1, y: 4, value: 1000 });
    expect(swapOptions(save, stage2, b.parts[0])).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000']);
  });
  it('値のない部品は null', () => {
    const d = addPart(EMPTY_BOARD, { type: 'diode', x: 1, y: 1 });
    expect(swapOptions(save, stage8, d.parts[0])).toBeNull();
  });
});
