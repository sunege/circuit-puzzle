import { describe, expect, it, vi } from 'vitest';
import { worldOf } from '../stages/worlds';

// 他のテストと状態を分けるため、読み込み前のモジュールを毎回新しく取る
async function fresh(): Promise<typeof import('./explain')> {
  vi.resetModules();
  return import('./explain');
}

describe('loadExplains', () => {
  it('頼んだ面のワールドの分だけを読む', async () => {
    const ex = await fresh();
    expect(ex.explainOf(1)).toBeUndefined(); // 読む前は無い
    await ex.loadExplains(1);
    const ids = worldOf(1)!.stages;
    expect(ex.allExplains().map((d) => d.stage)).toEqual(ids);
    expect(ex.explainOf(1)).toBeDefined();
    const other = worldOf(124)!;
    expect(other.id).not.toBe(worldOf(1)!.id);
    expect(ex.explainOf(124)).toBeUndefined(); // 別のワールドは読んでいない
  });

  it('2 回目からは読み直さず、同時に頼んでも 1 回', async () => {
    const ex = await fresh();
    const a = ex.loadExplains(1);
    const b = ex.loadExplains(1);
    await Promise.all([a, b]);
    const first = ex.explainOf(1);
    await ex.loadExplains(1);
    expect(ex.explainOf(1)).toBe(first);
  });

  it('解説のない面(単元の面)は何も読まずに終わる', async () => {
    const ex = await fresh();
    await ex.loadExplains(839);
    expect(ex.allExplains()).toEqual([]);
  });

  it('loadAllExplains で全部読む', async () => {
    const ex = await fresh();
    await ex.loadAllExplains();
    expect(ex.explainOf(1)).toBeDefined();
    expect(ex.explainOf(124)).toBeDefined();
  });
});
