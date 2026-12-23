import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, withFixedParts } from '../board/model';
import type { BoardState } from '../board/model';
import { allStages, getStage } from '../stages';
import { withoutKit } from '../stages/kitFixture';
import type { WorldDef } from '../stages/worlds';
import { REWARD_FIRST_CLEAR, REWARD_PER_STAR } from './economy';
import {
  applyClear,
  canPlay,
  createInitialSave,
  enterStage,
  fitBoardToStock,
  isFavorite,
  isInStock,
  nextPick,
  placeableItemCount,
  saveStageBoard,
  type SaveData,
  type StageStars,
  unlockSources,
} from './progress';

const ONE: StageStars = { clear: true, precision: false, cost: false };
const THREE: StageStars = { clear: true, precision: true, cost: true };

describe('初期データ', () => {
  it('coins 0、★ は電池 1.5 V・9 V、抵抗 1 kΩ・2 kΩ・10 kΩ・20 kΩ。面 1 だけ遊べる', () => {
    const s = createInitialSave();
    expect(s.coins).toBe(0);
    expect(s.version).toBe(6);
    expect(s.favorites).toEqual(['battery:1.5', 'battery:9', 'resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000']);
    expect(isFavorite(s, 'resistor:1000')).toBe(true);
    expect(isFavorite(s, 'resistor:3000')).toBe(false);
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
    expect(canPlay(clearOnly(4, 5), 6)).toBe(false); // 面 6 の 1 つ前は面 122、2 つ前は面 38
    expect(canPlay(clearOnly(38), 6)).toBe(true);
  });

  it('面 8 だけクリアすると面 9 と面 33 が遊べる。面 6・7 も初登場なので飛ばせない', () => {
    const save = clearOnly(8);
    expect(canPlay(save, 9)).toBe(true);
    expect(canPlay(save, 33)).toBe(true);
    expect(canPlay(save, 10)).toBe(false);
    expect(canPlay(clearOnly(33), 10)).toBe(true); // 面 10 の 1 つ前は面 123、2 つ前は面 33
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
    expect(unlockSources(6)).toEqual([38, 122]);
    expect(unlockSources(122)).toEqual([5, 38]);
    expect(unlockSources(39)).toEqual([7]);
    expect(unlockSources(8)).toEqual([7, 39]);
    expect(unlockSources(33)).toEqual([8, 9]);
    expect(unlockSources(10)).toEqual([33, 123]);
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
    expect(a.save.favorites.filter((k) => k === 'switch')).toHaveLength(1);
    expect(isInStock(a.save, 'switch')).toBe(true);
    const b = enterStage(a.save, getStage(5));
    expect(b.granted).toEqual({});
    expect(b.save).toBe(a.save);
  });

  it('面 3 は 1.8 kΩ、面 6 はコンデンサ 10・100・1000 µF が★ の末尾に入る', () => {
    const a = enterStage(createInitialSave(), getStage(3));
    expect(a.granted).toEqual({ 'resistor:1800': 2 });
    expect(a.save.favorites.at(-1)).toBe('resistor:1800');
    expect(isInStock(createInitialSave(), 'resistor:1800')).toBe(false);
    expect(isInStock(a.save, 'resistor:1800')).toBe(true);
    const b = enterStage(createInitialSave(), getStage(6));
    expect(b.granted).toEqual({ 'capacitor:0.00001': 1, 'capacitor:0.0001': 1, 'capacitor:0.001': 1 });
    expect(b.save.favorites.slice(-3)).toEqual(['capacitor:0.00001', 'capacitor:0.0001', 'capacitor:0.001']);
  });

  it('debut のない面では何も起きない', () => {
    const s = createInitialSave();
    const r = enterStage(s, getStage(1));
    expect(r.save).toBe(s);
    expect(r.granted).toEqual({});
  });
});

describe('placeableItemCount', () => {
  const stage2 = withoutKit(getStage(2), { limits: { resistor: 2 } }); // 抵抗の上限 2(T259: 部品セットを外して上限の面にした素材)
  const save = createInitialSave();
  const put = (board: BoardState, value: number, y: number): BoardState =>
    addPart(board, { type: 'resistor', x: 1, y, value });

  it('上限 2: 1 本置くとあと 1、2 本置くと抵抗はどの在庫の値も 0。★ かどうかは見ない', () => {
    const base = withFixedParts(stage2.fixedParts, EMPTY_BOARD);
    expect(placeableItemCount(save, stage2, base, 'resistor:1000')).toBe(2);
    const noFav = { ...save, favorites: [] };
    expect(placeableItemCount(noFav, stage2, base, 'resistor:1000')).toBe(2);
    const one = put(base, 1000, 1);
    expect(placeableItemCount(save, stage2, one, 'resistor:1000')).toBe(1);
    expect(placeableItemCount(save, stage2, one, 'resistor:2000')).toBe(1);
    const two = put(one, 1000, 4);
    expect(placeableItemCount(save, stage2, two, 'resistor:1000')).toBe(0);
    expect(placeableItemCount(save, stage2, two, 'resistor:2000')).toBe(0);
  });

  it('在庫にない品物・上限のない種類・不正なキーは 0。固定部品は数えない', () => {
    const base = withFixedParts(stage2.fixedParts, EMPTY_BOARD); // 9 V の電池は固定部品
    expect(placeableItemCount(save, stage2, base, 'resistor:3000')).toBe(0);
    expect(placeableItemCount(save, stage2, base, 'battery:9')).toBe(0);
    expect(placeableItemCount(save, stage2, base, 'resistor:1234')).toBe(0);
  });

  it('面 2 をクリアすると抵抗のどの値も在庫に入り、置ける', () => {
    const cleared = applyClear(save, 2, ONE, EMPTY_BOARD).save;
    expect(placeableItemCount(cleared, stage2, EMPTY_BOARD, 'resistor:3000')).toBe(2);
  });

  it('allowedValues にない値の品物は 0(面 3 は 1.8 kΩ だけ)', () => {
    const stage3 = withoutKit(getStage(3), { limits: { resistor: 2 }, allowedValues: { resistor: [1800] } });
    const s = enterStage(save, stage3).save;
    expect(placeableItemCount(s, stage3, EMPTY_BOARD, 'resistor:1000')).toBe(0);
    expect(placeableItemCount(s, stage3, EMPTY_BOARD, 'resistor:1800')).toBe(2);
    expect(placeableItemCount(save, stage3, EMPTY_BOARD, 'resistor:1800')).toBe(0); // まだ在庫にない
  });
});

describe('全ステージ', () => {
  it('全ステージが定義されている', () => {
    expect(allStages()).toHaveLength(146);
  });
});

describe('fitBoardToStock', () => {
  const stage = withoutKit(getStage(4), { limits: { resistor: 4 } }); // 抵抗の上限 4(部品セットを外して上限の面にした素材)
  const resistors = (...values: number[]): BoardState => {
    let b = withFixedParts(stage.fixedParts, EMPTY_BOARD);
    values.forEach((value, i) => {
      b = addPart(b, { type: 'resistor', x: 1, y: i, value });
    });
    return addWire(b, { x: 0, y: 0 }, { x: 1, y: 0 });
  };

  it('在庫にない品物の部品を外し、固定部品と配線は残す', () => {
    const board = resistors(1000, 3000, 1000, 2000); // 3 kΩ は在庫にない
    const fitted = fitBoardToStock(createInitialSave(), stage, board);
    const left = fitted.parts.filter((p) => !p.fixed).map((p) => p.value);
    expect(left).toEqual([1000, 1000, 2000]);
    expect(fitted.parts.filter((p) => p.fixed)).toHaveLength(stage.fixedParts.length);
    expect(fitted.wires).toHaveLength(1);
  });

  it('種類ごとの上限も超えない', () => {
    const fitted = fitBoardToStock(createInitialSave(), stage, resistors(1000, 1000, 1000, 1000, 1000));
    expect(fitted.parts.filter((p) => p.type === 'resistor' && !p.fixed)).toHaveLength(4);
  });

  it('在庫と上限に収まっていれば同じ盤面を返す', () => {
    const board = resistors(1000, 2000, 10000);
    expect(fitBoardToStock(createInitialSave(), stage, board)).toBe(board);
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
  it('値段のある種類の正しい値は全部在庫にあるが、不正なキーは在庫にない', () => {
    expect(isInStock(createInitialSave(), 'resistor:3000')).toBe(false);
    expect(isInStock(on, 'resistor:3000')).toBe(true);
    expect(isInStock(on, 'nonsense')).toBe(false);
  });
  it('クリア・星・コインには触れない', () => {
    expect(on.stages).toEqual({});
    expect(on.coins).toBe(0);
  });
});

describe('nextPick: 一覧の「つぎの面」(spec 3.73)', () => {
  const world: WorldDef[] = [{ id: 1, title: 'テスト', stages: [1, 2, 3, 4] }];
  const cleared = (...ids: number[]): SaveData =>
    ids.reduce((s, id) => applyClear(s, id, ONE, EMPTY_BOARD).save, createInitialSave());

  it('新しいセーブは最初の面', () => {
    expect(nextPick(createInitialSave(), world)).toBe(1);
  });
  it('飛ばして先をクリアしたら、飛ばした面でなくその先', () => {
    expect(nextPick(cleared(1, 3), world)).toBe(4);
  });
  it('最後の面までクリアして途中が残るときは途中の面', () => {
    expect(nextPick(cleared(1, 3, 4), world)).toBe(2);
  });
  it('全部クリアは null', () => {
    expect(nextPick(cleared(1, 2, 3, 4), world)).toBeNull();
  });
});
