import { describe, expect, it } from 'vitest';
import { defaultExtraHz, withExtraAmplitude } from './lab';

describe('足す波(T133)', () => {
  it('defaultExtraHz', () => {
    const cases: [number, number][] = [[0.5, 5], [1, 10], [2, 20], [50, 500], [500, 5000], [1000, 5000], [5000, 5000]];
    for (const [hz, want] of cases) expect(defaultExtraHz(hz)).toBe(want);
  });
  it('withExtraAmplitude', () => {
    const a = withExtraAmplitude({ wave: 'sine', amplitude: 5, hz: 1 }, 1);
    expect(a.extra).toEqual({ amplitude: 1, hz: 10 });
    const b = withExtraAmplitude(a, 2);
    expect(b.extra).toEqual({ amplitude: 2, hz: 10 });
    expect('extra' in withExtraAmplitude(b, null)).toBe(false);
  });
});
