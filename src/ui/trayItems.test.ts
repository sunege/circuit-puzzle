import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import { createInitialSave, enterStage } from '../game/progress';
import { NO_STARS } from '../game/progress';
import type { SaveData } from '../game/progress';
import { LAB_STAGE } from '../stages/lab';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';
import { favoriteItems, isTrayItem, swapOptions, trayItems, valuesFixedByStage } from './trayItems';

const stage2 = legacyLimitStage(getStage(2));
const stage8 = legacyLimitStage(getStage(8));
const save = createInitialSave();

describe('trayItems(トレイに並べる品物)', () => {
  it('allowedValues のない面は在庫のすべての値を、値の小さい順に(★ かどうかは見ない)', () => {
    expect(trayItems(save, stage2, 'resistor')).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000']);
    expect(trayItems({ ...save, favorites: [] }, stage2, 'resistor')).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000']);
    const all = trayItems({ ...save, stages: { 2: { cleared: true, stars: NO_STARS } } }, stage2, 'resistor');
    expect(all.length).toBeGreaterThan(100); // 抵抗を解放すると候補の全部
    expect(all).toContain('resistor:3300');
  });
  it('allowedValues のある種類は「使える値 ∩ 在庫」(面 3 は 1.8 kΩ だけ)', () => {
    const s = enterStage(save, legacyLimitStage(getStage(3))).save;
    expect(trayItems(s, legacyLimitStage(getStage(3)), 'resistor')).toEqual(['resistor:1800']);
    expect(trayItems({ ...s, favorites: [] }, legacyLimitStage(getStage(3)), 'resistor')).toEqual(['resistor:1800']);
    expect(trayItems(save, legacyLimitStage(getStage(3)), 'resistor')).toEqual([]); // 1.8 kΩ はまだ在庫にない
  });
  it('値のない種類は在庫にあれば type だけ', () => {
    const s = { ...save, debutsGranted: [5] };
    expect(trayItems(s, stage2, 'switch')).toEqual(['switch']);
    expect(trayItems(s, stage2, 'diode')).toEqual([]);
  });
  it('実験室は値の候補のすべて', () => {
    expect(trayItems({ ...save, favorites: [] }, LAB_STAGE, 'battery')).toEqual(['battery:1.5', 'battery:3', 'battery:5', 'battery:9']);
  });
});

describe('favoriteItems', () => {
  it('trayItems のうち ★ のものを値の小さい順に。在庫にない ★・使えない値の ★ は出さない', () => {
    const s: SaveData = { ...save, favorites: ['resistor:20000', 'resistor:1000', 'resistor:3300'] };
    expect(favoriteItems(s, stage2, 'resistor')).toEqual(['resistor:1000', 'resistor:20000']);
    expect(favoriteItems({ ...save, favorites: [] }, stage2, 'resistor')).toEqual([]);
    expect(favoriteItems({ ...s, favorites: ['resistor:1000'] }, legacyLimitStage(getStage(3)), 'resistor')).toEqual([]);
  });
});

describe('isTrayItem / valuesFixedByStage', () => {
  it('在庫・使える値 ∩ 在庫・実験室で決まる', () => {
    expect(valuesFixedByStage(stage2, 'resistor')).toBe(false);
    expect(valuesFixedByStage(legacyLimitStage(getStage(3)), 'resistor')).toBe(true);
    expect(isTrayItem({ ...save, favorites: [] }, stage2, 'resistor:1000')).toBe(true);
    expect(isTrayItem(save, stage2, 'resistor:3300')).toBe(false);
    expect(isTrayItem(save, LAB_STAGE, 'resistor:3300')).toBe(true);
  });
});

describe('swapOptions', () => {
  it('同じ種類の在庫の別の値を、値の小さい順に(盤に置いた分は引かない)', () => {
    const b = addPart(addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 20000 }), { type: 'resistor', x: 1, y: 4, value: 1000 });
    expect(swapOptions(save, stage2, b.parts[0])).toEqual(['resistor:1000', 'resistor:2000', 'resistor:10000']);
  });
  it('値のない部品は null', () => {
    const d = addPart(EMPTY_BOARD, { type: 'diode', x: 1, y: 1 });
    expect(swapOptions(save, stage8, d.parts[0])).toBeNull();
  });
});
