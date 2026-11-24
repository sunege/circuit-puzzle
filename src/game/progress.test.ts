import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../board/model';
import { allStages, getStage } from '../stages';
import { PRICES, REWARD_FIRST_CLEAR, REWARD_PER_STAR } from './economy';
import {
  applyClear,
  buy,
  canPlay,
  createInitialSave,
  enterStage,
  fitBoardToInventory,
  isPurchasable,
  placeableCount,
  saveStageBoard,
  sell,
  type SaveData,
  type StageStars,
} from './progress';

const ONE: StageStars = { clear: true, precision: false, cost: false };
const THREE: StageStars = { clear: true, precision: true, cost: true };

describe('初期データ', () => {
  it('coins 0、電池 1、抵抗 2。面 1 だけ遊べる', () => {
    const s = createInitialSave();
    expect(s.coins).toBe(0);
    expect(s.inventory).toEqual({ battery: 1, resistor: 2 });
    expect(canPlay(s, 1)).toBe(true);
    expect(canPlay(s, 2)).toBe(false);
  });

  it('面 n−1 をクリアすると面 n が遊べる', () => {
    const { save } = applyClear(createInitialSave(), 1, ONE, EMPTY_BOARD);
    expect(canPlay(save, 2)).toBe(true);
    expect(canPlay(save, 3)).toBe(false);
  });
});

describe('報酬', () => {
  it('初回クリアは 25 コイン、星 3 つで再クリアすると +10、星が減ってもコインは減らない', () => {
    const a = applyClear(createInitialSave(), 1, ONE, EMPTY_BOARD);
    expect(a.coinsEarned).toBe(REWARD_FIRST_CLEAR + REWARD_PER_STAR);
    expect(a.coinsEarned).toBe(25);
    const b = applyClear(a.save, 1, THREE, EMPTY_BOARD);
    expect(b.coinsEarned).toBe(10);
    expect(b.save.coins).toBe(35);
    const c = applyClear(b.save, 1, ONE, EMPTY_BOARD);
    expect(c.coinsEarned).toBe(0);
    expect(c.save.coins).toBe(35);
    expect(c.save.stages[1]?.stars).toEqual(THREE); // 論理和で残る
  });

  it('lastBoard を保存する。クリアしていなくても途中の盤面を保存できる', () => {
    const board = { parts: [], wires: [{ id: 'w1', from: { x: 0, y: 0 }, to: { x: 1, y: 0 } }] };
    const saved = saveStageBoard(createInitialSave(), 3, board);
    expect(saved.stages[3]).toEqual({ cleared: false, stars: { clear: false, precision: false, cost: false }, lastBoard: board });
    expect(canPlay(saved, 4)).toBe(false);
    expect(applyClear(saved, 3, ONE, EMPTY_BOARD).save.stages[3]?.lastBoard).toEqual(EMPTY_BOARD);
  });

  it('元の SaveData を書き換えない', () => {
    const s = createInitialSave();
    applyClear(s, 1, THREE, EMPTY_BOARD);
    expect(s).toEqual(createInitialSave());
  });
});

describe('初登場の支給', () => {
  it('面 5 に初めて入るとスイッチ 1 個、2 回目は支給されない', () => {
    const a = enterStage(createInitialSave(), getStage(5));
    expect(a.granted).toEqual({ switch: 1 });
    expect(a.save.inventory.switch).toBe(1);
    const b = enterStage(a.save, getStage(5));
    expect(b.granted).toEqual({});
    expect(b.save.inventory.switch).toBe(1);
  });

  it('debut のない面では何も起きない', () => {
    const s = createInitialSave();
    const r = enterStage(s, getStage(1));
    expect(r.save).toBe(s);
    expect(r.granted).toEqual({});
  });
});

describe('ショップ', () => {
  const cleared = (...ids: number[]): SaveData =>
    ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

  it('抵抗は面 2 クリア前は買えず、クリア後は 5 コインで買える', () => {
    const s1 = { ...cleared(1), coins: 100 };
    expect(isPurchasable(s1, 'resistor')).toBe(false);
    expect(() => buy(s1, 'resistor')).toThrow(Error);
    const s2 = { ...cleared(1, 2), coins: 100 };
    expect(isPurchasable(s2, 'resistor')).toBe(true);
    const bought = buy(s2, 'resistor');
    expect(bought.coins).toBe(95);
    expect(bought.inventory.resistor).toBe(3);
  });

  it('コイン不足で買うと Error', () => {
    const s = { ...cleared(1, 2), coins: 4 };
    expect(() => buy(s, 'resistor')).toThrow(Error);
  });

  it('売ると 5 コイン戻る。持っていなければ Error', () => {
    const s = cleared(1, 2);
    const sold = sell(s, 'resistor');
    expect(sold.coins).toBe(s.coins + 5);
    expect(sold.inventory.resistor).toBe(1);
    expect(() => sell(createInitialSave(), 'diode')).toThrow(Error);
  });

  it('売っていない種類は買えない・売れない', () => {
    const s = { ...cleared(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), coins: 1000 };
    expect(isPurchasable(s, 'acSource')).toBe(false);
    expect(() => buy(s, 'acSource')).toThrow(Error);
    expect(() => sell({ ...s, inventory: { acSource: 1 } }, 'acSource')).toThrow(Error);
  });
});

describe('placeableCount', () => {
  it('面 4(抵抗の上限 4)で手持ち 2・盤面 1 → 1', () => {
    const s = createInitialSave();
    expect(placeableCount(s, getStage(4), 'resistor', 1)).toBe(1);
  });

  it('0 未満にならない。上限のない種類は 0', () => {
    const s = createInitialSave();
    expect(placeableCount(s, getStage(4), 'resistor', 5)).toBe(0);
    expect(placeableCount(s, getStage(4), 'diode', 0)).toBe(0);
  });
});

describe('詰み防止', () => {
  it('面 1〜9 を星 1 つで初回クリアしたコインの合計が、面 4 と面 10 の追加購入以上', () => {
    let s = createInitialSave();
    for (let id = 1; id <= 9; id++) s = applyClear(s, id, ONE, EMPTY_BOARD).save;
    expect(s.coins).toBe(225);
    const need = PRICES.resistor * 1 + PRICES.diode * 3 + PRICES.capacitor * 1;
    expect(need).toBe(155);
    expect(s.coins).toBeGreaterThanOrEqual(need);
  });

  it('全ステージが定義されている', () => {
    expect(allStages()).toHaveLength(10);
  });
});

describe('fitBoardToInventory', () => {
  const stage = getStage(4);
  const three = (): ReturnType<typeof addPart> => {
    let b = withFixedParts(stage.fixedParts, EMPTY_BOARD);
    for (let i = 0; i < 3; i++) b = addPart(b, { type: 'resistor', x: 1, y: i, value: 1000 });
    return addWire(b, { x: 0, y: 0 }, { x: 1, y: 0 });
  };

  it('手持ちが足りない分の部品を外し、固定部品と配線は残す', () => {
    const board = three();
    const fitted = fitBoardToInventory(createInitialSave(), stage, board); // 抵抗は 2 個
    expect(fitted.parts.filter((p) => p.type === 'resistor' && !p.fixed)).toHaveLength(2);
    expect(fitted.parts.filter((p) => p.fixed)).toHaveLength(stage.fixedParts.length);
    expect(fitted.wires).toHaveLength(1);
  });

  it('手持ちが十分なら同じ盤面を返す', () => {
    const board = three();
    const save = { ...createInitialSave(), inventory: { battery: 1, resistor: 3 } };
    expect(fitBoardToInventory(save, stage, board)).toBe(board);
  });
});
