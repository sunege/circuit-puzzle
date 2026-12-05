import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { partCostText, stockChipInfo, stockGuide } from './trayStockModel';

const save = createInitialSave();
const stage4 = getStage(4);

describe('stockChipInfo', () => {
  it('手持ちは ON、在庫にあって手持ちにないものは OFF、在庫にないものは押せない', () => {
    expect(stockChipInfo(save, stage4, 'resistor:1000')).toMatchObject({ on: true });
    expect(stockChipInfo({ ...save, hand: [] }, stage4, 'resistor:1000')).toMatchObject({ on: false });
    expect(stockChipInfo(save, stage4, 'resistor:3300')).toMatchObject({ sub: '未解放', disabled: true });
    expect(stockChipInfo(save, stage4, 'resistor:3300').on).toBeUndefined();
  });
  it('今の値には current を付ける(ON/OFF とは別)', () => {
    expect(stockChipInfo(save, stage4, 'resistor:1000', 'resistor:1000')).toMatchObject({ on: true, current: true });
    expect(stockChipInfo({ ...save, hand: [] }, stage4, 'resistor:1000', 'resistor:1000')).toMatchObject({ on: false, current: true });
    expect(stockChipInfo(save, stage4, 'resistor:2000', 'resistor:1000').current).toBeUndefined();
  });
  it('その面で使えない値は薄くする', () => {
    const s: SaveData = { ...save, debugUnlockAll: true };
    expect(stockChipInfo(s, getStage(3), 'resistor:1000')).toMatchObject({ dim: true, title: 'この面では使えません' });
  });
});

describe('partCostText / stockGuide', () => {
  it('種類の値段を部品代として出す', () => {
    expect(partCostText('resistor')).toBe('部品代 5 コイン(コストの星の目安)');
  });
  it('手持ちが空なら出し方、使える値が決まっている種類はその注意', () => {
    expect(stockGuide(stage4, 'resistor', 0)).toBe('＋ 在庫から出してください');
    expect(stockGuide(stage4, 'resistor', 2)).toBe('ON の値がトレイと交換に並びます');
    expect(stockGuide(getStage(3), 'resistor', 0)).toContain('使える値が決まっています');
  });
});
