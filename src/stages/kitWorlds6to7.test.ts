// ワールド 6〜7 の部品セット(T261)。
import { describe, expect, it } from 'vitest';
import { getStage } from './index';

describe('ワールド 6〜7 の部品セット', () => {
  it('13 面は部品セットの面で、limits・allowedValues・slots がない', () => {
    for (const id of [44, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]) {
      const s = getStage(id);
      expect(s.kit, `id ${id}`).toBeDefined();
      expect(s.limits, `id ${id}`).toBeUndefined();
      expect(s.allowedValues, `id ${id}`).toBeUndefined();
      expect(s.slots, `id ${id}`).toBeUndefined();
    }
  });
  it('故障の面(id 40〜43)は部品セットの面でない', () => {
    for (const id of [40, 41, 42, 43]) {
      const s = getStage(id);
      expect(s.kit, `id ${id}`).toBeUndefined();
      expect(s.fault, `id ${id}`).toBeDefined();
    }
  });
  it('id 56 の NPN・PNP は部品セットから置く(固定でない)', () => {
    const s = getStage(56);
    expect(s.fixedParts.map((p) => p.id)).toEqual(['b1', 'b2', 'v1', 'r1']);
    expect(s.reference.parts.filter((p) => p.type === 'npn' || p.type === 'pnp').every((p) => !p.fixed)).toBe(true);
  });
});
