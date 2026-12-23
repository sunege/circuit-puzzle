import { describe, expect, it } from 'vitest';
import { allStages } from './index';
import { validateStage } from './validate';
import { WORLDS, displayNo, groupByWorld, nextStageId, orderIndex, stageOrder, worldOf } from './worlds';
import type { WorldDef } from './worlds';

describe('ワールドと面の並び(T55、T73)', () => {
  it('15 のワールドが面 1〜39・40〜47・50〜58・60〜149 を今の並びで持つ', () => {
    expect(WORLDS.map((w) => [w.stages[0], w.stages[w.stages.length - 1], w.stages.length])).toEqual([
      [1, 10, 17],
      [11, 125, 8],
      [16, 20, 7],
      [21, 25, 10],
      [26, 30, 13],
      [40, 47, 8],
      [50, 58, 10],
      [60, 139, 17],
      [72, 79, 9],
      [80, 85, 8],
      [86, 91, 6],
      [92, 97, 7],
      [98, 104, 7],
      [105, 111, 9],
      [113, 120, 10],
    ]);
    expect(WORLDS[0].stages).toEqual([1, 31, 2, 32, 3, 4, 5, 38, 122, 6, 7, 39, 8, 9, 33, 123, 10]);
    expect(WORLDS[1].stages).toEqual([11, 12, 13, 146, 124, 14, 15, 125]);
    expect(WORLDS[2].stages).toEqual([16, 17, 34, 18, 19, 134, 20]);
    expect(WORLDS[3].stages).toEqual([21, 22, 23, 126, 35, 24, 36, 127, 135, 25]);
    expect(WORLDS[4].stages).toEqual([26, 147, 27, 128, 136, 28, 148, 129, 137, 29, 130, 37, 30]);
    expect(WORLDS.map((w) => w.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(WORLDS[5].stages).toEqual([40, 44, 41, 45, 42, 46, 43, 47]);
    expect(WORLDS[5].opensAfter).toBe(10);
    expect(WORLDS[6].stages).toEqual([50, 51, 52, 53, 54, 55, 56, 57, 138, 58]);
    expect(WORLDS[6].opensAfter).toBe(25);
    expect(WORLDS[7].stages).toEqual([60, 61, 62, 63, 64, 65, 66, 67, 149, 68, 131, 70, 71, 69, 132, 133, 139]);
    expect(WORLDS[7].opensAfter).toBe(23);
    expect(WORLDS[8].stages).toEqual([72, 73, 74, 75, 76, 77, 78, 140, 79]);
    expect(WORLDS[8].opensAfter).toBe(25);
    expect(WORLDS[9].stages).toEqual([80, 81, 82, 83, 141, 84, 142, 85]);
    expect(WORLDS[9].opensAfter).toBe(56);
    expect(WORLDS[10].stages).toEqual([86, 87, 88, 89, 90, 91]);
    expect(WORLDS[10].opensAfter).toBe(56);
    expect(WORLDS[11].stages).toEqual([92, 93, 94, 143, 95, 96, 97]);
    expect(WORLDS[11].opensAfter).toBe(30);
    expect(WORLDS[12].stages).toEqual([98, 99, 100, 101, 102, 103, 104]);
    expect(WORLDS[12].opensAfter).toBe(30);
    expect(WORLDS[13].stages).toEqual([105, 106, 107, 108, 144, 112, 109, 110, 111]);
    expect(WORLDS[13].opensAfter).toBe(30);
  });

  it('allStages() のすべての id が stageOrder() にちょうど 1 回、逆に stageOrder() にない id がない', () => {
    const order = stageOrder();
    const ids = allStages().map((s) => s.id);
    expect(new Set(order).size).toBe(order.length);
    expect([...order].sort((a, b) => a - b)).toEqual([...ids].sort((a, b) => a - b));
  });

  it('worldOf は面の入るワールドを返し、並びにない id は undefined', () => {
    expect(worldOf(1)?.id).toBe(1);
    expect(worldOf(10)?.id).toBe(1);
    expect(worldOf(11)?.id).toBe(2);
    expect(worldOf(30)?.id).toBe(5);
    expect(worldOf(0)).toBeUndefined();
    expect(worldOf(31)?.id).toBe(1);
    expect(worldOf(34)?.id).toBe(3);
    expect(worldOf(37)?.id).toBe(5);
    expect(worldOf(38)?.id).toBe(1);
    expect(worldOf(40)?.id).toBe(6);
    expect(worldOf(44)?.id).toBe(6);
    expect(worldOf(50)?.id).toBe(7);
    expect(worldOf(999)).toBeUndefined();
  });

  it('ワールド 2 以降は表示の番号は並びの位置(練習の面が差し込まれる)、最後は null', () => {
    expect(stageOrder().map((id) => displayNo(id))).toEqual(Array.from({ length: 146 }, (_, i) => i + 1));
    expect(displayNo(50)).toBe(64);
    expect(displayNo(54)).toBe(68);
    expect(displayNo(55)).toBe(69);
    expect(displayNo(58)).toBe(73);
    expect(displayNo(31)).toBe(2);
    expect(displayNo(38)).toBe(8);
    expect(displayNo(39)).toBe(12);
    expect(displayNo(10)).toBe(17);
    expect(displayNo(11)).toBe(18);
    expect(orderIndex(1)).toBe(0);
    expect(nextStageId(1)).toBe(31);
    expect(nextStageId(31)).toBe(2);
    expect(nextStageId(5)).toBe(38);
    expect(nextStageId(38)).toBe(122);
    expect(nextStageId(7)).toBe(39);
    expect(nextStageId(39)).toBe(8);
    expect(nextStageId(10)).toBe(11);
    expect(nextStageId(17)).toBe(34);
    expect(nextStageId(34)).toBe(18);
    expect(nextStageId(30)).toBe(40);
    expect(nextStageId(43)).toBe(47);
    expect(nextStageId(47)).toBe(50);
    expect(nextStageId(54)).toBe(55);
    expect(nextStageId(58)).toBe(60);
    expect(nextStageId(64)).toBe(65);
    expect(nextStageId(67)).toBe(149);
    expect(nextStageId(149)).toBe(68);
    expect(nextStageId(71)).toBe(69);
    expect(nextStageId(97)).toBe(98);
    expect(nextStageId(98)).toBe(99);
    expect(nextStageId(104)).toBe(105);
    expect(nextStageId(111)).toBe(113);
    expect(nextStageId(115)).toBe(116);
    expect(nextStageId(118)).toBe(145);
    expect(nextStageId(145)).toBe(119);
    expect(nextStageId(119)).toBe(121);
    expect(nextStageId(121)).toBe(120);
    expect(nextStageId(120)).toBeNull();
    expect(displayNo(149)).toBe(82);
    expect(displayNo(68)).toBe(83);
    expect(displayNo(71)).toBe(86);
    expect(displayNo(60)).toBe(74);
    expect(displayNo(64)).toBe(78);
    expect(nextStageId(40)).toBe(44);
    expect(nextStageId(999)).toBeNull();
    expect(displayNo(999)).toBe(0);
  });

  it('groupByWorld は全 146 面を 17・8・7・10・13・8・10・17・9・8・6・7・7・9・10 に分ける', () => {
    const groups = groupByWorld(allStages());
    expect(groups.map((g) => g.stages.length)).toEqual([17, 8, 7, 10, 13, 8, 10, 17, 9, 8, 6, 7, 7, 9, 10]);
    expect(groups.flatMap((g) => g.stages.map((s) => s.id))).toEqual(stageOrder());
  });

  it('面のないワールドは出さない', () => {
    expect(groupByWorld([{ id: 3 }, { id: 12 }]).map((g) => g.world.id)).toEqual([1, 2]);
  });

  it('並びを入れ替えた WorldDef[] を渡すと、その並びに従う', () => {
    const swapped: WorldDef[] = [
      { id: 1, title: 'a', stages: [2, 1] },
      { id: 2, title: 'b', stages: [30, 3] },
    ];
    expect(stageOrder(swapped)).toEqual([2, 1, 30, 3]);
    expect(displayNo(1, swapped)).toBe(2);
    expect(displayNo(3, swapped)).toBe(4);
    expect(nextStageId(2, swapped)).toBe(1);
    expect(nextStageId(1, swapped)).toBe(30);
    expect(nextStageId(3, swapped)).toBeNull();
    expect(worldOf(30, swapped)?.id).toBe(2);
    expect(groupByWorld([{ id: 1 }, { id: 2 }, { id: 3 }], swapped).map((g) => g.stages.map((s) => s.id))).toEqual([[2, 1], [3]]);
  });
});

describe('面の文に「面 N」を書かない(T73)', () => {
  it('goal と hints に「面 N」が残っていない', () => {
    for (const s of allStages()) for (const t of [s.goal, ...s.hints]) expect(t, `ステージ id ${s.id}`).not.toMatch(/面 ?[0-9]/);
  });

  it('validateStage は goal の「面 N」を拒否する', () => {
    const base = JSON.parse(JSON.stringify(allStages()[0])) as Record<string, unknown>;
    expect(() => validateStage({ ...base, goal: 'ステージ 2 と同じ' })).toThrow(/ステージ N/);
    expect(() => validateStage({ ...base, hints: ['ステージ2を見る'] })).toThrow(/ステージ N/);
    expect(() => validateStage(base)).not.toThrow();
  });
});
