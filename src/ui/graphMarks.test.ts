import { describe, expect, it } from 'vitest';
import type { Burn } from '../stages/burn';
import { burnMark } from './graphMarks';

const b = (kind: Burn['kind'], atS: number): Burn => ({ partId: 'p', kind, what: 'current', value: 1, limit: 0.5, atS });

describe('burnMark', () => {
  it('空なら null', () => {
    expect(burnMark([])).toBeNull();
  });
  it('いちばん早い atS の 1 本', () => {
    expect(burnMark([b('led', 1.007), b('resistor', 0.084)])).toEqual({ t: 0.084, label: '焼けた(抵抗)' });
  });
});
