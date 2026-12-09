import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { LAB_STAGE } from '../stages/lab';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';
import { favoriteChipInfo, partCostText } from './trayStockModel';

const save = createInitialSave();
const stage4 = legacyLimitStage(getStage(4));

describe('favoriteChipInfo', () => {
  it('★ は ON(下段に ★)、在庫にあって ★ でないものは OFF、在庫にないものは押せない', () => {
    expect(favoriteChipInfo(save, stage4, 'resistor:1000')).toMatchObject({ on: true, sub: '★' });
    expect(favoriteChipInfo({ ...save, favorites: [] }, stage4, 'resistor:1000')).toMatchObject({ on: false, sub: '' });
    expect(favoriteChipInfo(save, stage4, 'resistor:3300')).toMatchObject({ sub: '未解放', disabled: true });
    expect(favoriteChipInfo(save, stage4, 'resistor:3300').on).toBeUndefined();
  });
  it('今の値には current を付ける(ON/OFF とは別)', () => {
    expect(favoriteChipInfo(save, stage4, 'resistor:1000', 'resistor:1000')).toMatchObject({ on: true, current: true });
    expect(favoriteChipInfo(save, stage4, 'resistor:2000', 'resistor:1000').current).toBeUndefined();
  });
  it('その面で使えない値は薄くする', () => {
    const s: SaveData = { ...save, debugUnlockAll: true };
    expect(favoriteChipInfo(s, legacyLimitStage(getStage(3)), 'resistor:1000')).toMatchObject({ dim: true, title: 'このステージでは使えません' });
  });
  it('実験室は在庫を見ず、読めないキーは付けられない', () => {
    expect(favoriteChipInfo(save, LAB_STAGE, 'resistor:3300')).toMatchObject({ on: false });
    expect(favoriteChipInfo(save, LAB_STAGE, 'capacitor:0.000000001')).toMatchObject({ disabled: true, title: '★ を付けられない値です' });
  });
});

describe('partCostText', () => {
  it('種類の値段を部品代として出す', () => {
    expect(partCostText('resistor')).toBe('部品代 5 コイン(コストの星の目安)');
  });
});
