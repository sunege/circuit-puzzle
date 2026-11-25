import { describe, expect, it } from 'vitest';
import { allStages } from './index';
import { WORLDS, groupByWorld, worldOf } from './worlds';

describe('ワールドの区切り(T55)', () => {
  it('5 つのワールドが面 1〜30 を隙間なく、重ならずに覆う', () => {
    expect(WORLDS.map((w) => [w.firstStage, w.lastStage])).toEqual([
      [1, 10],
      [11, 15],
      [16, 20],
      [21, 25],
      [26, 30],
    ]);
    for (let i = 1; i < WORLDS.length; i++) expect(WORLDS[i].firstStage).toBe(WORLDS[i - 1].lastStage + 1);
    for (const stage of allStages()) expect(worldOf(stage.id), `面 ${stage.id}`).toBeDefined();
    expect(WORLDS.map((w) => w.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('worldOf は面の入るワールドを返し、範囲外は undefined', () => {
    expect(worldOf(1)?.id).toBe(1);
    expect(worldOf(10)?.id).toBe(1);
    expect(worldOf(11)?.id).toBe(2);
    expect(worldOf(30)?.id).toBe(5);
    expect(worldOf(0)).toBeUndefined();
    expect(worldOf(31)).toBeUndefined();
  });

  it('groupByWorld は全 30 面を 10・5・5・5・5 に分ける', () => {
    const groups = groupByWorld(allStages());
    expect(groups.map((g) => g.stages.length)).toEqual([10, 5, 5, 5, 5]);
    expect(groups.flatMap((g) => g.stages.map((s) => s.id))).toEqual(allStages().map((s) => s.id));
  });

  it('面のないワールドは出さない', () => {
    expect(groupByWorld([{ id: 3 }, { id: 12 }]).map((g) => g.world.id)).toEqual([1, 2]);
  });
});
