import { describe, expect, it } from 'vitest';
import { GOODS } from '../game/economy';
import { buyGood } from '../game/goods';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { KIT_PEN_ID, KIT_SYNTH_ID } from '../game/economy';
import { labExampleGroups } from '../game/labExamples';
import { DESK_GOODS, DESK_KITS, clearedProgress, deskItems, deskKits } from './deskModel';

const save = (coins: number, extra: Partial<SaveData> = {}): SaveData => ({ ...createInitialSave(), coins, ...extra });
const sum = (xs: readonly { price: number }[]): number => xs.reduce((a, g) => a + g.price, 0);

describe('飾りの品物', () => {
  it('8 つで合計 1290、キットを除く品物全部で 2030(spec の数値)。キットは 3500(シンセ 1500・トレーサー 1000・お絵かき 1000)', () => {
    expect(DESK_GOODS).toHaveLength(8);
    expect(sum(DESK_GOODS)).toBe(1290);
    expect(sum(GOODS.filter((g) => g.kind === 'board' || g.kind === 'wire'))).toBe(540);
    expect(sum(GOODS.filter((g) => g.kind !== 'kit'))).toBe(2030);
    expect(sum(GOODS.filter((g) => g.kind === 'kit'))).toBe(3500);
  });
  it('値段の順に並び、どれにも一言がある', () => {
    const prices = DESK_GOODS.map((g) => g.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    for (const g of DESK_GOODS) expect(g.fact?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('deskItems', () => {
  it('何も持っていなければ空で「飾り 0 / 8」', () => {
    expect(deskItems(save(0))).toEqual({ items: [], countText: '飾り 0 / 8' });
  });
  it('買った順でなく GOODS の順。持っていない物は出ない', () => {
    let sv = save(2000);
    for (const id of ['desk-trophy', 'desk-mug', 'board-green', 'desk-tester']) sv = buyGood(sv, id);
    const v = deskItems(sv);
    expect(v.items.map((g) => g.id)).toEqual(['desk-mug', 'desk-tester', 'desk-trophy']);
    expect(v.countText).toBe('飾り 3 / 8');
  });
  it('全開放では 8 つ全部', () => {
    const v = deskItems(save(0, { debugUnlockAll: true }));
    expect(v.items.map((g) => g.id)).toEqual(DESK_GOODS.map((g) => g.id));
    expect(v.countText).toBe('飾り 8 / 8');
  });
});

describe('机のキット', () => {
  it('回路を含むキットはどれも机に出せる(シンセ・トレーサー・お絵かき)', () => {
    expect(DESK_KITS.map((k) => k.goodId)).toEqual(GOODS.filter((g) => g.kind === 'kit').map((g) => g.id));
    const groups = labExampleGroups(save(0)).map((g) => g.id);
    for (const k of DESK_KITS) expect(groups).toContain(k.groupId);
  });
  it('買ったキットだけ、全開放では全部出る。飾りの数には入らない', () => {
    expect(deskKits(save(0))).toEqual([]);
    expect(deskKits(buyGood(save(2000), KIT_PEN_ID)).map((k) => k.id)).toEqual(['desk-pen']);
    expect(deskKits(save(0, { debugUnlockAll: true })).map((k) => k.id)).toEqual(['desk-synth', 'desk-tracer', 'desk-pen']);
    expect(deskItems(buyGood(save(2000), KIT_SYNTH_ID)).countText).toBe('飾り 0 / 8');
  });
});

describe('clearedProgress', () => {
  it('一覧に並ぶ面の数を total に、クリアした面を cleared に数える(一覧の外の id は数えない)', () => {
    const none = clearedProgress(save(0));
    expect(none.cleared).toBe(0);
    expect(none.total).toBeGreaterThan(100);
    const cleared = { cleared: true, stars: { clear: true, precision: false, cost: false } };
    const some = clearedProgress(save(0, { stages: { 1: { ...cleared }, 31: { ...cleared }, 9999: { ...cleared } } as SaveData['stages'] }));
    expect(some).toEqual({ cleared: 2, total: none.total, stars: 2 });
  });
});
