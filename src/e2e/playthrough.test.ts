// ゲート 3・7: 初期データから、報酬だけで 101 面を想定解でクリアできる(DOM なし)。
// 「先に遊べる解放」で 1 面飛ばしたとき(T55)と、練習の面をすべて飛ばしたとき(T78)も詰まらないことを確かめる。
import { describe, expect, it } from 'vitest';
import { partItemKey } from '../board/items';
import type { ItemKey } from '../board/items';
import { EMPTY_BOARD, withFixedParts } from '../board/model';
import {
  applyClear,
  buy,
  canPlay,
  createInitialSave,
  enterStage,
  isCleared,
  isPurchasable,
  placeableItemCount,
  unlockSources,
} from '../game/progress';
import type { SaveData, StageStars } from '../game/progress';
import { answerStars } from '../stages/blackBox';
import { evaluateBoard } from '../stages/evaluate';
import { allStages, getStage } from '../stages';
import { stageOrder } from '../stages/worlds';
import type { StageDef } from '../stages/types';

type StarPolicy = (earned: StageStars) => StageStars;

interface Playthrough {
  save: SaveData;
  bought: Record<ItemKey, number>; // 買った品物と数
  boughtAt: Record<number, Record<ItemKey, number>>; // 面ごとに買った品物
  earned: number; // もらった報酬の合計
  spent: number; // 買い物に使ったコインの合計
  /** 並びで n 面目までをクリアした直後のセーブ(添字 n。0 は初期データ)。 */
  saves: SaveData[];
}

interface StageRun {
  save: SaveData;
  bought: Record<ItemKey, number>;
  earned: number;
  spent: number;
}

/** 面に入り、想定解に足りない品物だけを買い、想定解でクリアする。買えない・コインが足りない・クリアできないとテストが失敗する。 */
function playStage(start: SaveData, stage: StageDef, policy: StarPolicy): StageRun {
  expect(canPlay(start, stage.id), `面 ${stage.id} に入れる`).toBe(true);
  let save = enterStage(start, stage).save;
  const bought: Record<ItemKey, number> = {};
  let spent = 0;

  // 想定解に必要な品物(固定部品は数えない)
  const need: Record<ItemKey, number> = {};
  for (const p of stage.reference.parts) if (!p.fixed) need[partItemKey(p)] = (need[partItemKey(p)] ?? 0) + 1;

  const empty = withFixedParts(stage.fixedParts, EMPTY_BOARD);
  for (const [key, n] of Object.entries(need)) {
    const missing = n - placeableItemCount(save, stage, empty, key);
    if (missing > 0) expect(isPurchasable(save, key), `面 ${stage.id}: ${key} がショップで買える`).toBe(true);
    for (let i = 0; i < missing; i++) {
      // コインが足りなければ buy が例外を投げ、テストが失敗する
      const before = save.coins;
      save = buy(save, key);
      spent += before - save.coins;
      bought[key] = (bought[key] ?? 0) + 1;
    }
    expect(placeableItemCount(save, stage, empty, key), `面 ${stage.id}: ${key} が置ける`).toBeGreaterThanOrEqual(n);
  }

  // 想定解の部品を 1 つずつ置いていっても、置ける数が尽きない
  let board = empty;
  for (const p of stage.reference.parts) {
    expect(placeableItemCount(save, stage, board, partItemKey(p)), `面 ${stage.id}: ${p.id}`).toBeGreaterThan(0);
    board = { ...board, parts: [...board.parts, p] };
  }
  board = { ...board, wires: stage.reference.wires, ...(stage.reference.repaired ? { repaired: stage.reference.repaired } : {}) }; // 故障の面は交換(T105)

  const ev = evaluateBoard(stage, board);
  expect(ev.issues, `面 ${stage.id} の issues`).toEqual([]);
  if (!ev.judge) throw new Error('judge がありません');
  let earned = ev.judge.stars;
  if (stage.blackBox) {
    // 箱の面(T107): 実験の例を置いて 1 回測り、正解を 1 回目で選ぶ(合否は出ないので星は answerStars)
    expect(ev.judge.passed, `面 ${stage.id} は測るだけで合格にならない`).toBe(false);
    expect(ev.sim, `面 ${stage.id} の実験が動く`).toBeDefined();
    expect(stage.blackBox.choices.filter((c) => c.correct)).toHaveLength(1);
    earned = answerStars(1, 1, stage.blackBox.measureBudget);
  } else {
    expect(ev.judge.passed, `面 ${stage.id} がクリアできる`).toBe(true);
  }

  const cleared = applyClear(save, stage.id, policy(earned), board);
  expect(isCleared(cleared.save, stage.id)).toBe(true);
  expect(cleared.save.coins, `面 ${stage.id} の後のコイン`).toBeGreaterThanOrEqual(0);
  return { save: cleared.save, bought, earned: cleared.coinsEarned, spent };
}

/** 面 1〜47・50〜58・60〜91 を並びどおりに、想定解でクリアしていく。足りない品物はその場でショップで買う。 */
function playAll(policy: StarPolicy, skip: ReadonlySet<number> = new Set()): Playthrough {
  let save = createInitialSave();
  const bought: Record<ItemKey, number> = {};
  const boughtAt: Record<number, Record<ItemKey, number>> = {};
  const saves: SaveData[] = [save];
  let earned = 0;
  let spent = 0;

  for (const stage of stageOrder().map(getStage)) {
    if (skip.has(stage.id)) continue; // 飛ばす面は入らず、クリアもしない(saves には前の状態をそのまま積む)
    const run = playStage(save, stage, policy);
    save = run.save;
    earned += run.earned;
    spent += run.spent;
    for (const [key, n] of Object.entries(run.bought)) {
      bought[key] = (bought[key] ?? 0) + n;
      const here = (boughtAt[stage.id] ??= {});
      here[key] = (here[key] ?? 0) + n;
    }
    saves.push(save);
  }
  return { save, bought, boughtAt, earned, spent, saves };
}

const ALL_STARS: StarPolicy = (earned) => earned;
/** 練習の面(practice: true)の id。 */
const PRACTICE_IDS = new Set(allStages().filter((s) => s.practice).map((s) => s.id));
const CLEAR_ONLY: StarPolicy = () => ({ clear: true, precision: false, cost: false });

/**
 * 買う必要があるのは面 4 の 3 kΩ ×1、面 10 のダイオード ×2(面 8 の 1 個と面 33 の支給 1 個を足して 2 個ある)・330 µF ×1、面 19 の 1 H ×1、面 20 の 1000 µF ×1、
 * 面 21 の 680 Ω ×1、面 22 の 470 Ω ×1、面 24 の 4.7 kΩ ×1、面 25 のトランジスタ ×1・47 kΩ ×2(10 µF は面 36 の支給で足りる)、
 * 面 38 の支給で足りるので 20 kΩ は買わず、面 30 のオペアンプ ×1・10 kΩ ×1・22 µF ×1、面 50 の 39 kΩ ×1、面 53 の 470 Ω ×1、面 57 の 100 Ω ×1・4.7 kΩ ×2、面 58 の 10 kΩ ×1・220 Ω ×1・820 Ω ×1、面 67 の FET(N)×1・FET(P)×1(面 65・66 の支給は 1 個ずつ)、面 71 の XOR ×1(面 70 の支給は 1 個で、全加算器は 2 個要る) だけ
 * (面 11〜18・23・26・28・29・34〜47・72〜84 は支給と手持ちで足りる。トランスは面 72・73・74 の支給 10:1・1:1・20:1 で、面 74 の 2 個は 72 の 10:1 と 74 の 20:1)。
 */
const EXPECTED_PURCHASES = {
  4: { 'resistor:3000': 1 },
  10: { diode: 2, 'capacitor:0.00033': 1 },
  19: { 'inductor:1': 1 },
  20: { 'capacitor:0.001': 1 },
  21: { 'resistor:680': 1 },
  22: { 'resistor:470': 1 },
  24: { 'resistor:4700': 1 },
  25: { npn: 1, 'resistor:47000': 2 },
  30: { opamp: 1, 'resistor:10000': 1, 'capacitor:0.000022': 1 },
  50: { 'resistor:39000': 1 },
  53: { 'resistor:470': 1 },
  57: { 'resistor:100': 1, 'resistor:4700': 2 },
  58: { 'resistor:10000': 1, 'resistor:220': 1, 'resistor:820': 1 },
  67: { nmos: 1, pmos: 1 },
  71: { gateXor: 1 },
  82: { 'resistor:2200': 2 },
  104: { multiplier: 1 }, // 2 個目の乗算器(100 の debut の 1 個と合わせてボスの 2 個。T234)
};

/** 練習の面を飛ばすと、面 10 のダイオードは 3 個(面 8 の 1 個 + 2 個買う → 面 33 の支給がない分 +1)、面 25 の 10 µF も買う。 */
const EXPECTED_PURCHASES_NO_PRACTICE = {
  ...EXPECTED_PURCHASES,
  10: { diode: 3, 'capacitor:0.00033': 1 },
  25: { npn: 1, 'resistor:47000': 2, 'capacitor:0.00001': 1 },
};

describe('ゲート 3: 報酬だけで面 1〜47・50〜58・60〜104 を通しでクリアする', () => {
  it('星を全部取る進行: 全面クリア、コイン 0 以上、買うのは面 4・10・19〜22・24・25・30・50・53・57・58・67・71・82・104 だけ', () => {
    const { save, boughtAt } = playAll(ALL_STARS);
    expect(allStages()).toHaveLength(101);
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(boughtAt).toEqual(EXPECTED_PURCHASES);
  });

  it('クリアの星 1 つ分の報酬しか入らない進行でも詰まらない', () => {
    const { save, bought, boughtAt } = playAll(CLEAR_ONLY);
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    expect(boughtAt).toEqual(EXPECTED_PURCHASES);
    expect(bought).toEqual({
      'resistor:3000': 1,
      diode: 2,
      'capacitor:0.00033': 1,
      'inductor:1': 1,
      'capacitor:0.001': 1,
      'resistor:680': 1,
      'resistor:470': 2,
      'resistor:4700': 3,
      npn: 1,
      'resistor:47000': 2,
      opamp: 1,
      'resistor:10000': 2,
      'capacitor:0.000022': 1,
      'resistor:39000': 1,
      'resistor:100': 1,
      'resistor:220': 1,
      'resistor:820': 1,
      nmos: 1,
      pmos: 1,
      gateXor: 1,
      'resistor:2200': 2,
      multiplier: 1,
    });
  });
});

describe('ゲート 7: 101 面の経済(T55、T77)', () => {
  it('報酬の合計 − 買った金額 = 最後のコイン(初期 0)', () => {
    for (const policy of [ALL_STARS, CLEAR_ONLY]) {
      const { save, earned, spent } = playAll(policy);
      expect(save.coins).toBe(earned - spent);
    }
  }, 30000);

  it('星を全部取る進行は 報酬 3535・買い物 625・残り 2910、クリアの星だけは 報酬 2525・買い物 625・残り 1900', () => {
    const all = playAll(ALL_STARS);
    expect([all.earned, all.spent, all.save.coins]).toEqual([3535, 625, 2910]);
    const clearOnly = playAll(CLEAR_ONLY);
    expect([clearOnly.earned, clearOnly.spent, clearOnly.save.coins]).toEqual([2525, 625, 1900]);
  }, 30000);
});

describe('ゲート 7: 先に遊べる解放で 1 面飛ばしても詰まない(T55)', () => {
  // 面 n−2 までを順にクリア(クリアの星だけ = いちばん報酬が少ない)し、面 n−1 を飛ばして面 n に入る
  const { saves } = playAll(CLEAR_ONLY);
  const order = stageOrder();
  const skippable = order.filter((id, i) => i >= 2 && unlockSources(id).includes(order[i - 2]));

  it('飛ばせる面がある(初登場の面の次は飛ばせない)', () => {
    expect(skippable.length).toBeGreaterThan(0);
    expect(skippable).not.toContain(32); // 面 2(id)は抵抗の初登場で、その次の練習の面 32 は飛ばせない
    expect(skippable).toContain(3); // 練習の面 32 は初登場でないので、面 2 から面 32 を飛ばして 3 に入れる
    expect(skippable).toContain(2); // 練習の面 31 を飛ばして 2 に入れる
    expect(skippable).not.toContain(27); // 面 26 はオペアンプの初登場
  });

  it.each(skippable)('面 id %i: 2 つ前から飛んで入っても、想定解に要る品物が買えてクリアできる', (id) => {
    const i = order.indexOf(id);
    const start = saves[i - 1]; // 並びで i − 1 面目までをクリア済み(1 つ前の面は飛ばす)
    expect(isCleared(start, order[i - 1])).toBe(false);
    const run = playStage(start, getStage(id), CLEAR_ONLY);
    expect(run.save.coins).toBeGreaterThanOrEqual(0);
  });
});

describe('ゲート 7: 練習の面をすべて飛ばしても詰まない(T78)', () => {
  it('練習の面は 31〜37 の 7 面', () => {
    expect([...PRACTICE_IDS].sort((a, b) => a - b)).toEqual([31, 32, 33, 34, 35, 36, 37]);
  });

  it.each([
    ['星を全部取る', ALL_STARS],
    ['クリアの星だけ', CLEAR_ONLY],
  ] as const)('%s進行: 本番の 45 面がすべて遊べてクリアでき、練習の面は未クリアのまま', (_name, policy) => {
    const { save, boughtAt } = playAll(policy, PRACTICE_IDS);
    for (const stage of allStages()) expect(isCleared(save, stage.id), `面 ${stage.id}`).toBe(!stage.practice);
    expect(save.coins).toBeGreaterThanOrEqual(0);
    // 練習の面の支給(面 33 のダイオード、面 36 の 10 µF)を受けない分を買う
    expect(boughtAt).toEqual(EXPECTED_PURCHASES_NO_PRACTICE);
  });

  it('練習なしは 星全部 報酬 3290・買い物 695・残り 2595、クリアの星だけ 報酬 2350・買い物 695・残り 1655', () => {
    const all = playAll(ALL_STARS, PRACTICE_IDS);
    expect([all.earned, all.spent, all.save.coins]).toEqual([3290, 695, 2595]);
    const clearOnly = playAll(CLEAR_ONLY, PRACTICE_IDS);
    expect([clearOnly.earned, clearOnly.spent, clearOnly.save.coins]).toEqual([2350, 695, 1655]);
    expect(clearOnly.save.coins).toBe(clearOnly.earned - clearOnly.spent);
  }, 30000);
});
