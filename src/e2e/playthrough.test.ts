// ゲート 3: 初期データから、報酬だけで面 1〜30 を想定解でクリアできる(DOM なし)。
import { describe, expect, it } from 'vitest';
import { partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { EMPTY_BOARD, withFixedParts } from '../board/model';
import { applyClear, buy, canPlay, createInitialSave, enterStage, isCleared, placeableItemCount } from '../game/progress';
import type { SaveData, StageStars } from '../game/progress';
import { evaluateBoard } from '../stages/evaluate';
import { allStages } from '../stages';

type StarPolicy = (earned: StageStars) => StageStars;

interface Playthrough {
  save: SaveData;
  bought: Record<ItemKey, number>; // 買った品物と数
  boughtAt: Record<number, Record<ItemKey, number>>; // 面ごとに買った品物
}

/** 面 1〜30 を順に、想定解でクリアしていく。足りない品物はその場でショップで買う。 */
function playAll(policy: StarPolicy): Playthrough {
  let save = createInitialSave();
  const bought: Record<ItemKey, number> = {};
  const boughtAt: Record<number, Record<ItemKey, number>> = {};

  for (const stage of allStages()) {
    expect(canPlay(save, stage.id), `面 ${stage.id} に入れる`).toBe(true);
    save = enterStage(save, stage).save;

    // 想定解に必要な品物(固定部品は数えない)
    const need: Record<ItemKey, number> = {};
    for (const p of stage.reference.parts) if (!p.fixed) need[partItemKey(p)] = (need[partItemKey(p)] ?? 0) + 1;

    const empty = withFixedParts(stage.fixedParts, EMPTY_BOARD);
    for (const [key, n] of Object.entries(need)) {
      const missing = n - placeableItemCount(save, stage, empty, key);
      for (let i = 0; i < missing; i++) {
        // コインが足りなければ buy が例外を投げ、テストが失敗する
        save = buy(save, key);
        bought[key] = (bought[key] ?? 0) + 1;
        const here = (boughtAt[stage.id] ??= {});
        here[key] = (here[key] ?? 0) + 1;
      }
      expect(placeableItemCount(save, stage, empty, key), `面 ${stage.id}: ${key} が置ける`).toBeGreaterThanOrEqual(n);
    }

    // 想定解の部品を 1 つずつ置いていっても、置ける数が尽きない
    let board = empty;
    for (const p of stage.reference.parts) {
      expect(placeableItemCount(save, stage, board, partItemKey(p)), `面 ${stage.id}: ${p.id}`).toBeGreaterThan(0);
      board = { ...board, parts: [...board.parts, p] };
    }
    board = { ...board, wires: stage.reference.wires };

    const ev = evaluateBoard(stage, board);
    expect(ev.issues, `面 ${stage.id} の issues`).toEqual([]);
    expect(ev.judge?.passed, `面 ${stage.id} がクリアできる`).toBe(true);
    if (!ev.judge) throw new Error('judge がありません');

    save = applyClear(save, stage.id, policy(ev.judge.stars), board).save;
    expect(isCleared(save, stage.id)).toBe(true);
  }
  return { save, bought, boughtAt };
}

/**
 * 買う必要があるのは面 4 の 3 kΩ ×1、面 10 のダイオード ×3・330 µF ×1、面 19 の 1 H ×1、面 20 の 1000 µF ×1、
 * 面 21 の 680 Ω ×1、面 22 の 470 Ω ×1、面 24 の 4.7 kΩ ×1、面 25 のトランジスタ ×1・47 kΩ ×2・10 µF ×1、
 * 面 27 の 20 kΩ ×1、面 30 のオペアンプ ×1・10 kΩ ×1・22 µF ×1 だけ
 * (面 11〜18・23・26・28・29 は支給と手持ちで足りる)。
 */
const EXPECTED_PURCHASES = {
  4: { 'resistor:3000': 1 },
  10: { diode: 3, 'capacitor:0.00033': 1 },
  19: { 'inductor:1': 1 },
  20: { 'capacitor:0.001': 1 },
  21: { 'resistor:680': 1 },
  22: { 'resistor:470': 1 },
  24: { 'resistor:4700': 1 },
  25: { npn: 1, 'resistor:47000': 2, 'capacitor:0.00001': 1 },
  27: { 'resistor:20000': 1 },
  30: { opamp: 1, 'resistor:10000': 1, 'capacitor:0.000022': 1 },
};

describe('ゲート 3: 報酬だけで面 1〜30 を通しでクリアする', () => {
  it('星を全部取る進行: 全面クリア、コイン 0 以上、買うのは面 4・10・19〜22・24・25・27・30 だけ', () => {
    const { save, boughtAt } = playAll((earned) => earned);
    expect(allStages()).toHaveLength(30);
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(boughtAt).toEqual(EXPECTED_PURCHASES);
  });

  it('クリアの星 1 つ分の報酬しか入らない進行でも詰まらない', () => {
    const { save, bought, boughtAt } = playAll(() => ({ clear: true, precision: false, cost: false }));
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(boughtAt).toEqual(EXPECTED_PURCHASES);
    expect(bought).toEqual({
      'resistor:3000': 1,
      diode: 3,
      'capacitor:0.00033': 1,
      'inductor:1': 1,
      'capacitor:0.001': 1,
      'resistor:680': 1,
      'resistor:470': 1,
      'resistor:4700': 1,
      npn: 1,
      'resistor:47000': 2,
      'capacitor:0.00001': 1,
      'resistor:20000': 1,
      opamp: 1,
      'resistor:10000': 1,
      'capacitor:0.000022': 1,
    });
  });
});
