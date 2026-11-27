import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import { createInitialSave } from '../game/progress';
import { LAB_STAGE_ID } from '../stages/lab';
import { createAppStore, addCoins, gotoShop, gotoStage, leaveShop, resetSave, saveBoardNow, setLabSource } from './state';
import { grantedMessage } from './granted';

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
  it('品物ごとに「抵抗 1.8 kΩ を 2 個、もらった」「スイッチを 1 個、もらった」の形にする', () => {
    expect(grantedMessage({ 'resistor:1800': 2 })).toBe('抵抗 1.8 kΩ を 2 個、もらった');
    expect(grantedMessage({ switch: 1 })).toBe('スイッチを 1 個、もらった');
    expect(grantedMessage({ 'battery:1.5': 1, 'resistor:1800': 2 })).toBe('電池 1.5 V を 1 個、抵抗 1.8 kΩ を 2 個、もらった');
    expect(grantedMessage({})).toBe('');
  });

  it('同じ種類・同じ個数は値をまとめて「1 個ずつ」', () => {
    expect(grantedMessage({ 'capacitor:0.00001': 1, 'capacitor:0.0001': 1, 'capacitor:0.001': 1 })).toBe(
      'コンデンサ 10 µF・100 µF・1 mF を 1 個ずつ、もらった', // 1000 µF は formatValue の書式で 1 mF
    );
    expect(grantedMessage({ 'resistor:1000': 1, 'resistor:2000': 2 })).toBe('抵抗 1 kΩ を 1 個、抵抗 2 kΩ を 2 個、もらった');
  });
});

describe('実験室(T72)', () => {
  it('信号源の設定と盤面は save.lab に残り、入り直すと戻る(stages には入らない)', () => {
    const store = createAppStore();
    gotoStage(store, LAB_STAGE_ID);
    setLabSource(store, { wave: 'square', amplitude: 5, hz: 2 });
    const present = store.getState().play?.history.present ?? EMPTY_BOARD;
    const board = addPart(present, { type: 'resistor', x: 5, y: 3, value: 1000 });
    saveBoardNow(store, LAB_STAGE_ID, board);
    expect(store.getState().save.stages[LAB_STAGE_ID]).toBeUndefined();
    gotoStage(store, LAB_STAGE_ID);
    const back = store.getState().play;
    expect(back?.restored).toBe(true);
    expect(back?.history.present.parts.some((p) => p.type === 'resistor')).toBe(true);
    expect(back?.history.present.parts.find((p) => p.id === 'v1')?.params).toEqual({ wave: 'square', amplitude: 5, hz: 2 });
  });
});
