import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, setPartValue, validateBoard } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave, fitBoardToStock, placeableItemCount } from '../game/progress';
import { getStage } from '../stages';
import { kitStage54 } from '../stages/kitFixture';
import { constraintsOf } from '../stages/types';
import { pasteClip, pasteProblem } from './board/clipboard';
import type { Clip } from './board/clipboard';
import { availableCount, typeLimitReached } from './placement';
import { swapChipInfo, swapChoice } from './swapModel';
import { tabCountText, defaultPlaceKey, groupCountText } from './trayModel';
import { trayItems, favoriteItems } from './trayItems';
import { stepValueKey } from './valueStep';

// 在庫が空(初期のまま)のセーブでも、部品セットの品物は置ける
const save = createInitialSave();
const stage = kitStage54({ 'resistor:100000': 1 });
const put = (b: BoardState, value: number, y: number) => addPart(b, { type: 'resistor', x: 1, y, value });

describe('部品セットの面の置ける数・トレイ', () => {
  it('placeableItemCount: 種類の数 − 盤上の同じ種類(values にない値・部品セットにない種類は 0)', () => {
    expect(placeableItemCount(save, stage, EMPTY_BOARD, 'resistor:470')).toBe(7);
    expect(placeableItemCount(save, stage, put(EMPTY_BOARD, 1000, 1), 'resistor:470')).toBe(6);
    expect(placeableItemCount(save, stage, EMPTY_BOARD, 'diode')).toBe(0);
    expect(placeableItemCount(save, stage, EMPTY_BOARD, 'resistor:2200')).toBe(0);
    expect(availableCount(stage, EMPTY_BOARD, 'npn')).toBe(1);
  });
  it('trayItems は部品セットの値(小さい順)。★ は空', () => {
    expect(trayItems(save, stage, 'resistor')).toEqual(['resistor:470', 'resistor:1000', 'resistor:4700', 'resistor:10000', 'resistor:39000', 'resistor:100000']);
    expect(trayItems(save, stage, 'diode')).toEqual([]);
    expect(favoriteItems(save, stage, 'resistor')).toEqual([]);
  });
  it('右肩は「盤上/count」', () => {
    expect(tabCountText(stage, put(EMPTY_BOARD, 470, 1), 'resistor')).toBe('1/7');
  });
  it('defaultPlaceKey: 最後に使った値(values にある)→ values の最小', () => {
    expect(defaultPlaceKey(save, stage, EMPTY_BOARD, 'resistor')).toBe('resistor:470');
    expect(defaultPlaceKey(save, stage, EMPTY_BOARD, 'resistor', 'resistor:10000')).toBe('resistor:10000');
    expect(defaultPlaceKey(save, stage, EMPTY_BOARD, 'resistor', 'resistor:2200')).toBe('resistor:470'); // values にない
    let b = put(EMPTY_BOARD, 470, 1);
    b = put(b, 470, 3);
    expect(defaultPlaceKey(save, stage, b, 'resistor', 'resistor:470')).toBe('resistor:470'); // 値で数は減らない
  });
  it('fitBoardToStock: values にない値と、種類の数を超える部品を後ろから外す。固定部品は残す', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 9, y: 9, value: 123, fixed: true });
    for (let i = 0; i < 8; i++) b = put(b, 1000, 1 + i * 2);
    b = put(b, 2200, 20);
    const fit = fitBoardToStock(save, stage, b);
    expect(fit.parts.filter((p) => !p.fixed).map((p) => p.value)).toEqual(Array(7).fill(1000));
    expect(fit.parts.some((p) => p.fixed)).toBe(true);
    const odd = fitBoardToStock(save, stage, put(put(EMPTY_BOARD, 2200, 1), 470, 3));
    expect(odd.parts.map((p) => p.value)).toEqual([470]);
  });
});

describe('部品セットの面の交換・◀ ▶', () => {
  const board = put(put(EMPTY_BOARD, 470, 1), 4700, 3);
  const part = board.parts[0]; // 470 Ω
  it('swapChoice: values のほかの値はすべて swap(残りの文は出ない)', () => {
    expect(swapChoice(save, stage, board, part, 'resistor:4700')).toEqual({ kind: 'swap' });
    expect(swapChipInfo(swapChoice(save, stage, board, part, 'resistor:4700')).sub).toBe('');
    expect(swapChoice(save, stage, board, part, 'resistor:470')).toEqual({ kind: 'current' });
    expect(swapChoice(save, stage, board, part, 'resistor:2200')).toMatchObject({ kind: 'blocked', short: '使えません' });
  });
  it('10 kΩ と 20 kΩ だけの面でも、置いた 10 kΩ を 20 kΩ に替えられる', () => {
    const two = kitStage54({ 'resistor:20000': 1 });
    const b = put(put(EMPTY_BOARD, 10000, 1), 20000, 3);
    expect(swapChoice(save, two, b, b.parts[0], 'resistor:20000').kind).toBe('swap');
    const swapped = setPartValue(b, b.parts[0].id, 20000);
    expect(validateBoard(swapped, constraintsOf(two))).toEqual([]);
  });
  it('stepValueKey: values の中で隣へ動く(残りは見ない)', () => {
    expect(stepValueKey(save, stage, board, part, 1)).toBe('resistor:1000');
    expect(stepValueKey(save, stage, board, part, -1)).toBeNull();
    const top = put(EMPTY_BOARD, 100000, 1).parts[0];
    expect(stepValueKey(save, stage, put(EMPTY_BOARD, 100000, 1), top, 1)).toBeNull();
  });
  it('まとまりの種類の交換は、まとまりが上限に達していても替えられる(T267)', () => {
    const b = addPart(addPart(EMPTY_BOARD, { type: 'npn', x: 4, y: 4 }), { type: 'npn', x: 8, y: 4 });
    const withPnp = { ...stage, kit: { ...stage.kit, transistor: { count: 2, types: ['npn', 'pnp'] } } } as typeof stage;
    expect(swapChoice(save, withPnp, b, b.parts[0], 'pnp')).toMatchObject({ kind: 'swap' });
    expect(swapChoice(save, stage, b, b.parts[0], 'pnp')).toMatchObject({ kind: 'blocked' }); // types にない
  });
  it('トレイのまとまりのボタンは、まとまりの残りを 1 回だけ出す(T267)', () => {
    const two = { ...stage, kit: { ...stage.kit, transistor: { count: 2, types: ['npn', 'pnp'] } } } as typeof stage;
    const b = addPart(EMPTY_BOARD, { type: 'npn', x: 4, y: 4 });
    expect(groupCountText(two, b, ['npn', 'pnp'])).toBe('1/2');
    expect(availableCount(two, b, 'pnp')).toBe(1);
    expect(typeLimitReached(two, addPart(b, { type: 'pnp', x: 8, y: 4 }), 'npn')).toBe(true);
  });
});

describe('部品セットの面の貼り付け', () => {
  const clip = (n: number, value = 470): Clip => ({
    parts: Array.from({ length: n }, (_, i) => ({ type: 'resistor' as const, x: 2, y: 1 + i * 2, rot: 0 as const, value })),
    wires: [],
  });
  it('種類の数に収まれば貼れ、超えると全体を断る', () => {
    expect(pasteProblem(EMPTY_BOARD, stage, clip(7), save)).toBeNull();
    expect(pasteProblem(EMPTY_BOARD, stage, clip(8), save)).toBe('抵抗がステージの上限(7 個)を超えます');
    expect(pasteProblem(put(EMPTY_BOARD, 1000, 1), stage, clip(7), save)).not.toBeNull(); // 盤上の分を引く
    expect(pasteClip(EMPTY_BOARD, stage, clip(2), save).ok).toBe(true);
  });
  it('まとまりの上限を超える貼り付けを断る(T267)', () => {
    const two = { ...stage, kit: { ...stage.kit, transistor: { count: 2, types: ['npn', 'pnp'] } } } as typeof stage;
    const tr = (...types: ('npn' | 'pnp')[]): Clip => ({ parts: types.map((type, i) => ({ type, x: 2, y: 1 + i * 3, rot: 0 as const })), wires: [] });
    expect(pasteProblem(EMPTY_BOARD, two, tr('npn', 'pnp'), save)).toBeNull();
    expect(pasteProblem(EMPTY_BOARD, two, tr('npn', 'pnp', 'npn'), save)).toBe('トランジスタがステージの上限(2 個)を超えます');
    expect(pasteProblem(addPart(EMPTY_BOARD, { type: 'pnp', x: 8, y: 8 }), two, tr('npn', 'npn'), save)).toBe('トランジスタがステージの上限(2 個)を超えます');
  });
  it('values にない値は断る', () => {
    expect(pasteProblem(EMPTY_BOARD, stage, clip(1, 2200), save)).not.toBeNull();
  });
});
