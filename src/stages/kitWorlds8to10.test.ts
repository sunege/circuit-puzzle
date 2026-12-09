// ワールド 8〜10 の部品セット(T262)。
import { describe, expect, it } from 'vitest';
import { getStage } from './index';

describe('ワールド 8〜10 の部品セット', () => {
  it('26 面(id 60〜85)は部品セットの面で、limits・allowedValues・slots がない', () => {
    for (let id = 60; id <= 85; id++) {
      const s = getStage(id);
      expect(s.kit, `id ${id}`).toBeDefined();
      expect(s.limits, `id ${id}`).toBeUndefined();
      expect(s.allowedValues, `id ${id}`).toBeUndefined();
      expect(s.slots, `id ${id}`).toBeUndefined();
    }
  });
});
