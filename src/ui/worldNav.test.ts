import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../game/progress';
import { allStages } from '../stages';
import { groupByWorld } from '../stages/worlds';
import { activeSectionId } from './sectionNav';
import { totalStars, worldNavItems } from './worldNav';

const groups = groupByWorld(allStages());
const all = { clear: true, precision: true, cost: true };

describe('worldNavItems(T235)', () => {
  it('ワールドごとに 番号・題・面の範囲・星。はじめはワールド 1 だけ鍵がない', () => {
    const items = worldNavItems(createInitialSave(), groups);
    expect(items).toHaveLength(groups.length);
    expect(items[0]).toEqual({ id: 1, title: '直流と時間', sub: 'ステージ 1〜17', got: 0, total: 51, complete: false, locked: false });
    expect(items[1]).toMatchObject({ id: 2, sub: 'ステージ 18〜25', total: 24, locked: true });
    expect(items.filter((it) => !it.locked).map((it) => it.id)).toEqual([1]);
  });

  it('星を全部取ると complete、前の面をクリアすると鍵が外れる', () => {
    const save = createInitialSave();
    for (const id of [11, 12, 13, 146, 124, 14, 15, 125]) save.stages[id] = { cleared: true, stars: all };
    save.stages[10] = { cleared: true, stars: { clear: true, precision: false, cost: false } };
    const items = worldNavItems(save, groups);
    const w2 = items.find((it) => it.id === 2);
    expect(w2).toMatchObject({ got: 24, total: 24, complete: true, locked: false });
    // ワールド 6 は面 id 10 のクリアで開く
    expect(items.find((it) => it.id === 6)?.locked).toBe(false);
    expect(items.find((it) => it.id === 1)).toMatchObject({ got: 1, complete: false });
  });

  it('全開放ではどれも鍵がない。合計は全ワールドの和', () => {
    const save = { ...createInitialSave(), debugUnlockAll: true as const };
    const items = worldNavItems(save, groups);
    expect(items.every((it) => !it.locked)).toBe(true);
    const sum = totalStars(items);
    expect(sum.total).toBe(allStages().filter((s) => groups.some((g) => g.stages.includes(s))).length * 3);
    expect(sum.got).toBe(0);
  });
});

describe('activeSectionId(T235・T236)', () => {
  const tops = [
    { id: 1, top: 100 },
    { id: 2, top: 500 },
    { id: 3, top: 900 },
  ];
  it('先頭: どの見出しもまだ上にないときは最初のワールド', () => {
    expect(activeSectionId(tops, 0, 50)).toBe(1);
  });
  it('途中: 見出しが scrollTop + threshold より上にある最後のワールド', () => {
    expect(activeSectionId(tops, 600, 50)).toBe(2);
  });
  it('最後: 一番下までスクロールすると最後のワールド', () => {
    expect(activeSectionId(tops, 2000, 50)).toBe(3);
  });
  it('見出しちょうどの位置はそのワールドに入る', () => {
    expect(activeSectionId(tops, 450, 50)).toBe(2);
    expect(activeSectionId(tops, 449, 50)).toBe(1);
  });
  it('見出しがなければ undefined', () => {
    expect(activeSectionId([], 0, 50)).toBeUndefined();
  });
});
