import { describe, expect, it } from 'vitest';
import { createInitialSave } from '../../game/progress';
import { allStages } from '../../stages';
import { chaptersForWorld } from '../../learn/chapters';
import { groupByWorld } from '../../stages/worlds';
import { lockText, shortLockText, worldStars, worldStarsText } from './stageSelect';

describe('鍵の文(T50)', () => {
  it('条件が 1 つなら「面 N をクリアすると解放」、2 つなら「面 N か面 M をクリアすると解放」', () => {
    expect(lockText(32)).toBe('ステージ 3 をクリアすると解放');
    expect(lockText(39)).toBe('ステージ 11 をクリアすると解放');
    expect(lockText(6)).toBe('ステージ 8 か ステージ 9 をクリアすると解放');
    expect(lockText(5)).toBe('ステージ 5 か ステージ 6 をクリアすると解放');
  });
  it('shortLockText はカードに出す短い文', () => {
    expect(shortLockText(32)).toBe('3 をクリア');
    expect(shortLockText(6)).toBe('8 か 9 をクリア');
  });
});

describe('ワールドの星(T55)', () => {
  it('ワールドの面で取った星を数え、取れる数は面の数 × 3', () => {
    const save = createInitialSave();
    const stages = allStages().filter((s) => s.id >= 11 && s.id <= 15);
    save.stages[11] = { cleared: true, stars: { clear: true, precision: true, cost: true } };
    save.stages[12] = { cleared: true, stars: { clear: true, precision: false, cost: true } };
    save.stages[3] = { cleared: true, stars: { clear: true, precision: true, cost: true } }; // 別のワールド
    expect(worldStars(save, stages)).toEqual({ got: 5, total: 15 });
    expect(worldStarsText(worldStars(save, stages))).toBe('★ 5 / 15');
  });
});

describe('ワールドの「学ぶ」(T145)', () => {
  it('見出しに「学ぶ」が出るのはワールド 1〜13(9〜13 は応用編の第 12・14・15・17・18 章)', () => {
    const ids = groupByWorld(allStages()).filter((g) => chaptersForWorld(g.world.id).length > 0).map((g) => g.world.id);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});
