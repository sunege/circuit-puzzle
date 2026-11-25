import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { createInitialSave } from '../game/progress';
import { createAppStore, addCoins, gotoShop, gotoStage, leaveShop, resetSave, saveBoardNow } from './state';
import { grantedMessage } from './screens/play';

describe('面に入る・ショップの行き来', () => {
  it('初登場の素子を 1 回だけ支給し、granted に入れる', () => {
    const store = createAppStore();
    gotoStage(store, 5);
    expect(store.getState().play?.granted).toEqual({ switch: 1 });
    expect(store.getState().save.inventory.switch).toBe(1);
    gotoStage(store, 5);
    expect(store.getState().play?.granted).toEqual({});
    expect(store.getState().save.inventory.switch).toBe(1);
  });

  it('前回の盤面を復元する(restored)。なければ固定部品だけ', () => {
    const store = createAppStore();
    gotoStage(store, 2);
    expect(store.getState().play?.restored).toBe(false);
    const board = addPart(store.getState().play?.history.present ?? EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 1000 });
    saveBoardNow(store, 2, board);
    gotoStage(store, 2);
    expect(store.getState().play?.restored).toBe(true);
    expect(store.getState().play?.history.present.parts.filter((p) => p.type === 'resistor')).toHaveLength(1);
  });

  it('ショップの戻るボタンは来た面か一覧へ', () => {
    const store = createAppStore();
    gotoStage(store, 1);
    gotoShop(store, 1);
    expect(store.getState().screen).toBe('shop');
    leaveShop(store);
    expect(store.getState().screen).toBe('play');
    expect(store.getState().play?.stageId).toBe(1);
    gotoShop(store);
    leaveShop(store);
    expect(store.getState().screen).toBe('stageSelect');
  });

  it('addCoins と resetSave', () => {
    const store = createAppStore();
    addCoins(store, 50);
    expect(store.getState().save.coins).toBe(50);
    resetSave(store);
    expect(store.getState().save).toEqual(createInitialSave());
  });
});

describe('grantedMessage', () => {
  it('「コンデンサ 100 µF を 1 個もらった」「スイッチを 1 個もらった」の形にする', () => {
    expect(grantedMessage({ 'capacitor:0.0001': 1 })).toBe('コンデンサ 100 µF を 1 個もらった');
    expect(grantedMessage({ switch: 1 })).toBe('スイッチを 1 個もらった');
    expect(grantedMessage({ 'battery:1.5': 1, 'resistor:1800': 2 })).toBe('電池 1.5 V を 1 個、抵抗 1.8 kΩ を 2 個もらった');
    expect(grantedMessage({})).toBe('');
  });
});
