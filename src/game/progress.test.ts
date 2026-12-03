import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { allStages, getStage } from '../stages';
import type { WorldDef } from '../stages/worlds';
import { PRICES, REWARD_FIRST_CLEAR, REWARD_PER_STAR } from './economy';
import {
  applyClear,
  buy,
  canPlay,
  canPlayLab,
  createInitialSave,
  enterStage,
  fitBoardToInventory,
  isPurchasable,
  ownedCount,
  ownedTypeCount,
  placeableItemCount,
  saveStageBoard,
  sell,
  type SaveData,
  type StageStars,
  unlockSources,
} from './progress';

const ONE: StageStars = { clear: true, precision: false, cost: false };
const THREE: StageStars = { clear: true, precision: true, cost: true };

describe('初期データ', () => {
  it('coins 0、電池 1.5 V・9 V、抵抗 1 kΩ ×2・2 kΩ・10 kΩ・20 kΩ。面 1 だけ遊べる', () => {
    const s = createInitialSave();
    expect(s.coins).toBe(0);
    expect(s.inventory).toEqual({
      'battery:1.5': 1,
      'battery:9': 1,
      'resistor:1000': 2,
      'resistor:2000': 1,
      'resistor:10000': 1,
      'resistor:20000': 1,
    });
    expect(ownedCount(s, 'resistor:1000')).toBe(2);
    expect(ownedCount(s, 'resistor:3000')).toBe(0);
    expect(ownedTypeCount(s, 'resistor')).toBe(5);
    expect(ownedTypeCount(s, 'battery')).toBe(2);
    expect(canPlay(s, 1)).toBe(true);
    expect(canPlay(s, 2)).toBe(false);
  });

  it('面 n−1 をクリアすると面 n が遊べる', () => {
    const { save } = applyClear(createInitialSave(), 1, ONE, EMPTY_BOARD);
    expect(canPlay(save, 2)).toBe(true);
    expect(canPlay(save, 3)).toBe(false); // 面 2(抵抗の初登場)は飛ばせない
  });
});

describe('解放(T50)', () => {
  const clearOnly = (...ids: number[]): SaveData =>
    ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

  it('面 3 だけクリアすると面 4 と面 5 が遊べる(面 4 は初登場の面でない)', () => {
    const save = clearOnly(3);
    expect(canPlay(save, 4)).toBe(true);
    expect(canPlay(save, 5)).toBe(true);
    expect(canPlay(save, 6)).toBe(false);
  });

  it('面 5(スイッチの初登場)は飛ばせない: 面 4 だけクリアで面 6 は遊べない', () => {
    const save = clearOnly(4);
    expect(canPlay(save, 5)).toBe(true);
    expect(canPlay(save, 6)).toBe(false);
    expect(canPlay(clearOnly(4, 5), 6)).toBe(true);
  });

  it('面 8 だけクリアすると面 9 と面 33 が遊べる。面 6・7 も初登場なので飛ばせない', () => {
    const save = clearOnly(8);
    expect(canPlay(save, 9)).toBe(true);
    expect(canPlay(save, 33)).toBe(true);
    expect(canPlay(save, 10)).toBe(false);
    expect(canPlay(clearOnly(9), 10)).toBe(true);
    expect(canPlay(clearOnly(5), 7)).toBe(false);
    expect(canPlay(clearOnly(6), 8)).toBe(false);
  });

  it('解放の条件の面', () => {
    expect(unlockSources(1)).toEqual([]);
    expect(unlockSources(31)).toEqual([1]);
    expect(unlockSources(2)).toEqual([1, 31]);
    expect(unlockSources(32)).toEqual([2]); // 面 2 は抵抗の初登場
    expect(unlockSources(3)).toEqual([2, 32]);
    expect(unlockSources(5)).toEqual([3, 4]);
    expect(unlockSources(38)).toEqual([5]); // 面 5 はスイッチの初登場
    expect(unlockSources(6)).toEqual([5, 38]);
    expect(unlockSources(39)).toEqual([7]);
    expect(unlockSources(8)).toEqual([7, 39]);
    expect(unlockSources(33)).toEqual([8, 9]);
    expect(unlockSources(10)).toEqual([9, 33]);
  });
});

describe('解放は並び順で決まる(T73)', () => {
  // 並びを入れ替えたワールド: 面 id 4 → 3 → 5 → 6 → 1 → 2 の順
  const worlds: WorldDef[] = [{ id: 1, title: 't', stages: [4, 3, 5, 6, 1, 2] }];
  const clearOnly = (...ids: number[]): SaveData =>
    ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

  it('並びの最初の面は遊べ、1 つ前のクリアで開く', () => {
    expect(canPlay(createInitialSave(), 4, worlds)).toBe(true);
    expect(canPlay(createInitialSave(), 1, worlds)).toBe(false);
    expect(canPlay(clearOnly(4), 3, worlds)).toBe(true);
  });

  it('2 つ前のクリアで開くが、1 つ前が初登場の面(id 5)なら飛ばせない', () => {
    expect(canPlay(clearOnly(4), 5, worlds)).toBe(true); // 1 つ前は id 3(初登場でない)
    expect(canPlay(clearOnly(3), 6, worlds)).toBe(false); // 1 つ前は id 5(スイッチの初登場)
    expect(canPlay(clearOnly(3, 5), 6, worlds)).toBe(true);
  });

  it('unlockSources は id を並び順で返す', () => {
    expect(unlockSources(4, worlds)).toEqual([]);
    expect(unlockSources(3, worlds)).toEqual([4]);
    expect(unlockSources(5, worlds)).toEqual([4, 3]);
    expect(unlockSources(6, worlds)).toEqual([5]);
    expect(unlockSources(1, worlds)).toEqual([6]); // 1 つ前の id 6 はコンデンサの初登場
    expect(unlockSources(99, worlds)).toEqual([]);
  });

  it('並びにない id は遊べない', () => {
    expect(canPlay(createInitialSave(), 99, worlds)).toBe(false);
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

  it('面 3 は 1.8 kΩ ×2、面 6 はコンデンサ 10・100・1000 µF を 1 個ずつ', () => {
    const a = enterStage(createInitialSave(), getStage(3));
    expect(a.granted).toEqual({ 'resistor:1800': 2 });
    expect(ownedCount(a.save, 'resistor:1800')).toBe(2);
    const b = enterStage(createInitialSave(), getStage(6));
    expect(b.granted).toEqual({ 'capacitor:0.00001': 1, 'capacitor:0.0001': 1, 'capacitor:0.001': 1 });
    expect(ownedTypeCount(b.save, 'capacitor')).toBe(3);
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

  it('抵抗は面 2 クリア前は買えず、クリア後は値を選んで 5 コインで買える', () => {
    const s1 = { ...cleared(1), coins: 100 };
    expect(isPurchasable(s1, 'resistor:3000')).toBe(false);
    expect(() => buy(s1, 'resistor:3000')).toThrow(Error);
    const s2 = { ...cleared(1, 2), coins: 100 };
    expect(isPurchasable(s2, 'resistor:3000')).toBe(true);
    const bought = buy(s2, 'resistor:3000');
    expect(bought.coins).toBe(95);
    expect(ownedCount(bought, 'resistor:3000')).toBe(1);
    expect(ownedCount(buy(bought, 'resistor:1000'), 'resistor:1000')).toBe(3);
    expect(bought.coins - buy(s2, 'resistor:1000000').coins).toBe(0); // 値によらず同じ値段
  });

  it('電池は面 1 クリア後に電圧ごとに 10 コインで買える', () => {
    const s = { ...cleared(1), coins: 100 };
    const bought = buy(s, 'battery:5');
    expect(bought.coins).toBe(90);
    expect(ownedCount(bought, 'battery:5')).toBe(1);
  });

  it('不正なキー(候補にない値・値の要らない種類に値)は買えない', () => {
    const s = { ...cleared(1, 2, 3, 4, 5, 6, 7, 8), coins: 1000 };
    for (const key of ['resistor:1234', 'resistor', 'switch:1', 'capacitor:0.5', 'laser']) {
      expect(isPurchasable(s, key), key).toBe(false);
      expect(() => buy(s, key), key).toThrow(Error);
    }
  });

  it('インダクタは面 16 をクリアするまで鍵がかかり、クリア後は 40 コインで買える(T44)', () => {
    const before = { ...cleared(...Array.from({ length: 15 }, (_, i) => i + 1)), coins: 1000 };
    expect(isPurchasable(before, 'inductor:0.1')).toBe(false);
    expect(() => buy(before, 'inductor:0.1')).toThrow(Error);
    const after = { ...applyClear(before, 16, ONE, EMPTY_BOARD).save, coins: 1000 };
    expect(isPurchasable(after, 'inductor:0.1')).toBe(true);
    expect(isPurchasable(after, 'inductor:0.5')).toBe(false); // 候補にない値
    const bought = buy(after, 'inductor:0.001');
    expect(bought.coins).toBe(960);
    expect(ownedCount(bought, 'inductor:0.001')).toBe(1);
  });

  it('可変抵抗は面 11、可変コンデンサは面 14 をクリアすると買え、値段は 30・40 コイン(T45)', () => {
    const s10 = { ...cleared(...Array.from({ length: 10 }, (_, i) => i + 1)), coins: 1000 };
    expect(isPurchasable(s10, 'pot:10000')).toBe(false);
    const s11 = { ...applyClear(s10, 11, ONE, EMPTY_BOARD).save, coins: 1000 };
    expect(isPurchasable(s11, 'pot:10000')).toBe(true);
    expect(buy(s11, 'pot:1000').coins).toBe(970);
    expect(isPurchasable(s11, 'varcap:0.0001')).toBe(false);
    const s14 = { ...applyClear(applyClear(applyClear(s11, 12, ONE, EMPTY_BOARD).save, 13, ONE, EMPTY_BOARD).save, 14, ONE, EMPTY_BOARD).save, coins: 1000 };
    expect(isPurchasable(s14, 'varcap:0.0001')).toBe(true);
    expect(buy(s14, 'varcap:0.000001').coins).toBe(960);
  });

  it('コイン不足で買うと Error', () => {
    const s = { ...cleared(1, 2), coins: 4 };
    expect(() => buy(s, 'resistor:1000')).toThrow(Error);
  });

  it('売ると同額が戻る。持っていない品物は Error。0 になった項目は消える', () => {
    const s = cleared(1, 2);
    const sold = sell(s, 'resistor:1000');
    expect(sold.coins).toBe(s.coins + 5);
    expect(ownedCount(sold, 'resistor:1000')).toBe(1);
    const gone = sell(s, 'resistor:2000');
    expect('resistor:2000' in gone.inventory).toBe(false);
    expect(() => sell(s, 'resistor:3000')).toThrow(Error);
    expect(() => sell(createInitialSave(), 'diode')).toThrow(Error);
  });

  it('売っていない種類は買えない・売れない', () => {
    const s = { ...cleared(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), coins: 1000 };
    expect(isPurchasable(s, 'acSource')).toBe(false);
    expect(() => buy(s, 'acSource')).toThrow(Error);
    expect(() => sell({ ...s, inventory: { acSource: 1 } }, 'acSource')).toThrow(Error);
  });
});

describe('placeableItemCount', () => {
  const stage2 = getStage(2); // 抵抗の上限 2
  const save = { ...createInitialSave(), inventory: { 'resistor:1000': 2, 'resistor:2000': 1 } };
  const put = (board: BoardState, value: number, y: number): BoardState =>
    addPart(board, { type: 'resistor', x: 1, y, value });

  it('手持ち 1 kΩ ×2・上限 2: 1 本置くと 1 kΩ はあと 1、2 本置くと抵抗はどの値も 0', () => {
    const base = withFixedParts(stage2.fixedParts, EMPTY_BOARD);
    expect(placeableItemCount(save, stage2, base, 'resistor:1000')).toBe(2);
    const one = put(base, 1000, 1);
    expect(placeableItemCount(save, stage2, one, 'resistor:1000')).toBe(1);
    expect(placeableItemCount(save, stage2, one, 'resistor:2000')).toBe(1);
    const two = put(one, 1000, 4);
    expect(placeableItemCount(save, stage2, two, 'resistor:1000')).toBe(0);
    expect(placeableItemCount(save, stage2, two, 'resistor:2000')).toBe(0);
  });

  it('手持ちにない品物・上限のない種類・不正なキーは 0。固定部品は数えない', () => {
    const base = withFixedParts(stage2.fixedParts, EMPTY_BOARD); // 9 V の電池は固定部品
    expect(placeableItemCount(save, stage2, base, 'resistor:3000')).toBe(0);
    expect(placeableItemCount({ ...save, inventory: { 'battery:9': 1 } }, stage2, base, 'battery:9')).toBe(0);
    expect(placeableItemCount(save, stage2, base, 'resistor:1234')).toBe(0);
  });

  it('allowedValues にない値の品物は 0(面 3 は 1.8 kΩ だけ)', () => {
    const stage3 = getStage(3);
    const s = { ...save, inventory: { 'resistor:1000': 2, 'resistor:1800': 2 } };
    expect(placeableItemCount(s, stage3, EMPTY_BOARD, 'resistor:1000')).toBe(0);
    expect(placeableItemCount(s, stage3, EMPTY_BOARD, 'resistor:1800')).toBe(2);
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
    expect(allStages()).toHaveLength(71);
  });
});

describe('fitBoardToInventory', () => {
  const stage = getStage(4); // 抵抗の上限 4
  const resistors = (...values: number[]): BoardState => {
    let b = withFixedParts(stage.fixedParts, EMPTY_BOARD);
    values.forEach((value, i) => {
      b = addPart(b, { type: 'resistor', x: 1, y: i, value });
    });
    return addWire(b, { x: 0, y: 0 }, { x: 1, y: 0 });
  };

  it('品物ごとの手持ちを超える部品を後ろから外し、固定部品と配線は残す', () => {
    const board = resistors(1000, 3000, 1000, 1000); // 1 kΩ は 2 本、3 kΩ は 0 本しかない
    const fitted = fitBoardToInventory(createInitialSave(), stage, board);
    const left = fitted.parts.filter((p) => !p.fixed).map((p) => p.value);
    expect(left).toEqual([1000, 1000]);
    expect(fitted.parts.filter((p) => p.fixed)).toHaveLength(stage.fixedParts.length);
    expect(fitted.wires).toHaveLength(1);
  });

  it('種類ごとの上限も超えない', () => {
    const save = { ...createInitialSave(), inventory: { 'resistor:1000': 9 } };
    const fitted = fitBoardToInventory(save, stage, resistors(1000, 1000, 1000, 1000, 1000));
    expect(fitted.parts.filter((p) => p.type === 'resistor' && !p.fixed)).toHaveLength(4);
  });

  it('手持ちが十分なら同じ盤面を返す', () => {
    const board = resistors(1000, 2000, 10000);
    expect(fitBoardToInventory(createInitialSave(), stage, board)).toBe(board);
  });
});

describe('debugUnlockAll(T79)', () => {
  const on = { ...createInitialSave(), debugUnlockAll: true as const };
  it('並びにあるすべての面が遊べ、並びにない id は遊べない', () => {
    const ids = allStages().map((x) => x.id);
    expect(ids.every((id) => canPlay(on, id))).toBe(true);
    expect(canPlay(on, 9999)).toBe(false);
    expect(canPlay(createInitialSave(), ids[ids.length - 1])).toBe(false);
  });
  it('実験室に入れる', () => {
    expect(canPlayLab(createInitialSave())).toBe(false);
    expect(canPlayLab(on)).toBe(true);
  });
  it('ショップの品物は全部買えるが、不正なキーは買えない', () => {
    expect(isPurchasable(createInitialSave(), 'resistor:3000')).toBe(false);
    expect(isPurchasable(on, 'resistor:3000')).toBe(true);
    expect(isPurchasable(on, 'nonsense')).toBe(false);
  });
  it('クリア・星・コインには触れない', () => {
    expect(on.stages).toEqual({});
    expect(on.coins).toBe(0);
  });
});
