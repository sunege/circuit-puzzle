// ゲート 3・7: 初期データから、146 面を想定解でクリアできる(DOM なし)。素子は売り買いせず、各面に入った時点で想定解の品物が在庫にある。
// 「先に遊べる解放」で 1 面飛ばしたとき(T55)と、練習の面をすべて飛ばしたとき(T78)も詰まらないことを確かめる。
import { describe, expect, it } from 'vitest';
import { partItemKey } from '../board/items';
import { EMPTY_BOARD, withFixedParts } from '../board/model';
import {
  applyClear,
  canPlay,
  createInitialSave,
  enterStage,
  isCleared,
  isInStock,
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
  earned: number; // もらった報酬の合計
  /** 並びで n 面目までをクリアした直後のセーブ(添字 n。0 は初期データ)。 */
  saves: SaveData[];
}

interface StageRun {
  save: SaveData;
  earned: number;
}

/** 面に入り、想定解の品物がすべて在庫にあることを確かめて、想定解でクリアする。 */
function playStage(start: SaveData, stage: StageDef, policy: StarPolicy): StageRun {
  expect(canPlay(start, stage.id), `面 ${stage.id} に入れる`).toBe(true);
  const save = enterStage(start, stage).save;

  // 想定解に必要な品物(固定部品は数えない)
  const need: Record<string, number> = {};
  for (const p of stage.reference.parts) if (!p.fixed) need[partItemKey(p)] = (need[partItemKey(p)] ?? 0) + 1;

  const empty = withFixedParts(stage.fixedParts, EMPTY_BOARD);
  for (const [key, n] of Object.entries(need)) {
    expect(isInStock(save, key), `面 ${stage.id}: ${key} が在庫にある`).toBe(true);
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
  return { save: cleared.save, earned: cleared.coinsEarned };
}

/** 並びどおりに、想定解で全面をクリアしていく(`skip` の面は入らない)。 */
function playAll(policy: StarPolicy, skip: ReadonlySet<number> = new Set()): Playthrough {
  let save = createInitialSave();
  const saves: SaveData[] = [save];
  let earned = 0;

  for (const stage of stageOrder().map(getStage)) {
    if (skip.has(stage.id)) continue; // 飛ばす面は入らず、クリアもしない(saves には前の状態をそのまま積む)
    const run = playStage(save, stage, policy);
    save = run.save;
    earned += run.earned;
    saves.push(save);
  }
  return { save, earned, saves };
}

const ALL_STARS: StarPolicy = (earned) => earned;
/** 練習の面(practice: true)の id。 */
const PRACTICE_IDS = new Set(allStages().filter((s) => s.practice).map((s) => s.id));
const CLEAR_ONLY: StarPolicy = () => ({ clear: true, precision: false, cost: false });

describe('ゲート 3: 面 1〜47・50〜58・60〜149 を通しでクリアする', () => {
  it.each([
    ['星を全部取る', ALL_STARS],
    ['クリアの星だけ', CLEAR_ONLY],
  ] as const)('%s進行: 全面クリアし、各面に入った時点で想定解の品物がすべて在庫にある', (_name, policy) => {
    const { save } = playAll(policy);
    expect(allStages()).toHaveLength(146);
    for (const stage of allStages()) expect(isCleared(save, stage.id)).toBe(true);
  }, 30000);
});

describe('ゲート 7: 146 面の経済(売買なし)', () => {
  it('星を全部取る進行は 5110 コイン、クリアの星だけは 3650 コイン(残りのコイン = 報酬)', () => {
    const all = playAll(ALL_STARS);
    expect([all.earned, all.save.coins]).toEqual([5110, 5110]);
    const clearOnly = playAll(CLEAR_ONLY);
    expect([clearOnly.earned, clearOnly.save.coins]).toEqual([3650, 3650]);
  }, 30000);
});

describe('ゲート 7: 先に遊べる解放で 1 面飛ばしても詰まない(T55)', () => {
  // 面 n−2 までを順にクリア(クリアの星だけ)し、面 n−1 を飛ばして面 n に入る
  const { saves } = playAll(CLEAR_ONLY);
  const order = stageOrder();
  const skippable = order.filter((id, i) => i >= 2 && unlockSources(id).includes(order[i - 2]));

  it('飛ばせる面がある(初登場の面の次は飛ばせない)', () => {
    expect(skippable.length).toBeGreaterThan(0);
    expect(skippable).not.toContain(32); // 面 2(id)は抵抗の初登場で、その次の練習の面 32 は飛ばせない
    expect(skippable).toContain(3); // 練習の面 32 は初登場でないので、面 2 から面 32 を飛ばして 3 に入れる
    expect(skippable).toContain(2); // 練習の面 31 を飛ばして 2 に入れる
    expect(skippable).not.toContain(147); // 面 26 はオペアンプの初登場で、並びで次の 147 は飛ばせない
  });

  it.each(skippable)('面 id %i: 2 つ前から飛んで入っても、想定解の品物が在庫にありクリアできる', (id) => {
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
    ['星を全部取る', ALL_STARS, 4865],
    ['クリアの星だけ', CLEAR_ONLY, 3475],
  ] as const)('%s進行: 本番の 139 面がすべて遊べてクリアでき、練習の面は未クリアのまま。報酬 %i', (_name, policy, reward) => {
    const { save, earned } = playAll(policy, PRACTICE_IDS);
    for (const stage of allStages()) expect(isCleared(save, stage.id), `面 ${stage.id}`).toBe(!stage.practice);
    expect([earned, save.coins]).toEqual([reward, reward]);
  }, 30000);
});
