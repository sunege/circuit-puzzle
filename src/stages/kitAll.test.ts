// 全面の部品セット(T263)。ワールドに並ぶ面は、故障の面を除いてすべて部品セットの面。
import { describe, expect, it } from 'vitest';
import { WORLDS } from './worlds';
import { getStage } from './index';

describe('全面の部品セット', () => {
  const ids = WORLDS.flatMap((w) => w.stages);
  it('ワールドに面が並んでいる', () => {
    expect(ids.length).toBeGreaterThanOrEqual(100);
  });
  it('故障の面を除き kit があり、limits・allowedValues・slots がない。故障の面には kit がない', () => {
    for (const id of ids) {
      const s = getStage(id);
      if (s.fault) {
        expect(s.kit, `id ${id}`).toBeUndefined();
      } else {
        expect(s.kit, `id ${id}`).toBeDefined();
        expect(s.limits, `id ${id}`).toBeUndefined();
        expect(s.allowedValues, `id ${id}`).toBeUndefined();
        expect(s.slots, `id ${id}`).toBeUndefined();
      }
    }
  });
});
