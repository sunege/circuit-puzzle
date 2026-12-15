import { describe, expect, it } from 'vitest';
import { figure } from './validate';

const system = { num: [1], den: [1, 2] };
const poles = (extra: Record<string, unknown>): unknown => ({ kind: 'poles', systems: [system], ...extra });

describe('poles の検証', () => {
  it('正しい図を通す', () => {
    const fig = {
      kind: 'poles',
      systems: [{ num: ['R*C', 0], den: ['R*C', 1], label: 'ハイパス' }],
      params: { R: 1000, C: 1e-6 },
      re: { min: -2000, max: 500 },
      circle: { r: '1/(R*C)', label: 'ω₀' },
      values: true,
      caption: '図',
    };
    expect(figure(fig, 'f')).toEqual(fig);
  });

  it.each([
    [{ systems: [{ num: [1], den: [1] }] }, /den は 2〜5 個/],
    [{ systems: [{ num: [1], den: [0, 1] }] }, /den\[0\] は 0 にできません/],
    [{ systems: [{ num: [0, 0], den: [1, 1] }] }, /num は全部を 0 にできません/],
    [{ systems: [system, system, system, system] }, /systems は 1〜3 個/],
    [{ re: { min: 1, max: 1 } }, /re\.max は min\(1\)より大きく/],
    [{ circle: { r: 0 } }, /circle\.r は 0 より大きい/],
    [{ circle: { r: 1, label: '123456789' } }, /circle\.label は 8 文字まで/],
    [{ systems: [{ ...system, label: '' }] }, /label は空でない/],
  ])('不正な図は理由つきで落とす %#', (extra, reason) => {
    expect(() => figure(poles(extra), 'f')).toThrow(reason);
  });
});
