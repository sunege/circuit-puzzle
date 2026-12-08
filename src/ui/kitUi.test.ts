import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave, fitBoardToStock, placeableItemCount } from '../game/progress';
import { kitStage54 } from '../stages/kitFixture';
import { pasteClip } from './board/clipboard';
import type { Clip } from './board/clipboard';
import { availableCount } from './placement';
import { swapChipInfo, swapChoice } from './swapModel';
import { tabCountText, defaultPlaceKey } from './trayModel';
import { trayItems, favoriteItems } from './trayItems';
import { stepValueKey } from './valueStep';

// 在庫が空(初期のまま)のセーブでも、部品セットの品物は置ける
const save = createInitialSave();
const stage = kitStage54({ 'resistor:100000': 1 });
const put = (b: BoardState, value: number, y: number) => addPart(b, { type: 'resistor', x: 1, y, value });

describe('部品セットの面の置ける数・トレイ', () => {
  it('placeableItemCount: 部品セットの個数 − 盤上の同じ品物(部品セットにないキーは 0)', () => {
    expect(placeableItemCount(save, stage, EMPTY_BOARD, 'resistor:470')).toBe(2);
    expect(placeableItemCount(save, stage, put(EMPTY_BOARD, 470, 1), 'resistor:470')).toBe(1);
    expect(placeableItemCount(save, stage, EMPTY_BOARD, 'resistor:2200')).toBe(0);
    expect(availableCount(stage, EMPTY_BOARD, 'npn')).toBe(1);
  });
  it('trayItems は部品セットの値(小さい順)。★ は空', () => {
    expect(trayItems(save, stage, 'resistor')).toEqual(['resistor:470', 'resistor:1000', 'resistor:4700', 'resistor:10000', 'resistor:39000', 'resistor:100000']);
    expect(trayItems(save, stage, 'diode')).toEqual([]);
    expect(favoriteItems(save, stage, 'resistor')).toEqual([]);
  });
  it('右肩は「盤上/上限」', () => {
    expect(tabCountText(stage, put(EMPTY_BOARD, 470, 1), 'resistor')).toBe('1/7');
  });
  it('defaultPlaceKey: 最後に使った値(残りあり)→ 小さい順で最初に残りのある値', () => {
    expect(defaultPlaceKey(save, stage, EMPTY_BOARD, 'resistor')).toBe('resistor:470');
    expect(defaultPlaceKey(save, stage, EMPTY_BOARD, 'resistor', 'resistor:10000')).toBe('resistor:10000');
    let b = put(EMPTY_BOARD, 470, 1);
    b = put(b, 470, 3);
    expect(defaultPlaceKey(save, stage, b, 'resistor', 'resistor:470')).toBe('resistor:1000');
  });
  it('fitBoardToStock: 部品セットの個数を超える部品を後ろから外す。固定部品は残す', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 9, y: 9, value: 123, fixed: true });
    for (let i = 0; i < 3; i++) b = put(b, 1000, 1 + i * 2);
    b = put(b, 2200, 8);
    const fit = fitBoardToStock(save, stage, b);
    expect(fit.parts.filter((p) => !p.fixed).map((p) => p.value)).toEqual([1000]);
    expect(fit.parts.some((p) => p.fixed)).toBe(true);
  });
});

describe('部品セットの面の交換・◀ ▶', () => {
  let board = put(EMPTY_BOARD, 470, 1);
  board = put(board, 470, 3); // 470 は残り 0
  board = put(board, 1000, 5);
  const part = board.parts[2]; // 1 kΩ
  it('swapChoice: 残りがあれば swap(残り n)、残り 0 は押せない', () => {
    expect(swapChoice(save, stage, board, part, 'resistor:4700')).toEqual({ kind: 'swap', left: 1 });
    expect(swapChipInfo(swapChoice(save, stage, board, part, 'resistor:4700')).sub).toBe('残り 1');
    const c = swapChoice(save, stage, board, part, 'resistor:470');
    expect(c).toMatchObject({ kind: 'blocked', short: '残りなし', title: '部品セットに残っていません' });
    expect(swapChoice(save, stage, board, part, 'resistor:1000')).toEqual({ kind: 'current' });
  });
  it('stepValueKey: 部品セットの値の中で、残りのあるものだけ', () => {
    expect(stepValueKey(save, stage, board, part, 1)).toBe('resistor:4700');
    expect(stepValueKey(save, stage, board, part, -1)).toBeNull(); // 470 は残りなし
    const top = put(EMPTY_BOARD, 100000, 1).parts[0];
    expect(stepValueKey(save, stage, put(EMPTY_BOARD, 100000, 1), top, 1)).toBeNull();
  });
});

describe('部品セットの面の貼り付け', () => {
  const clip = (n: number): Clip => ({
    parts: Array.from({ length: n }, (_, i) => ({ type: 'resistor' as const, x: 2, y: 1 + i * 2, rot: 0 as const, value: 470 })),
    wires: [],
  });
  it('残りに収まれば貼れ、超えると全体を断る', () => {
    expect(pasteClip(EMPTY_BOARD, stage, clip(2), save).ok).toBe(true);
    const r = pasteClip(EMPTY_BOARD, stage, clip(3), save);
    expect(r).toEqual({ ok: false, reason: '抵抗 470 Ω が部品セットの残りを超えます' });
  });
});
