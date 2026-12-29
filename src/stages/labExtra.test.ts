import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import type { SourceParams } from '../sim/types';
import { defaultExtraHz, labCoarseNote, labDtFor, withExtra, withMod } from './lab';

describe('合成波(T133)', () => {
  it('defaultExtraHz', () => {
    const cases: [number, number][] = [[0.5, 5], [1, 10], [2, 20], [50, 500], [500, 5000], [1000, 5000], [5000, 5000]];
    for (const [hz, want] of cases) expect(defaultExtraHz(hz)).toBe(want);
  });
  it('withExtra', () => {
    const p: SourceParams = { wave: 'sine', amplitude: 5, hz: 1 };
    const a = withExtra(p, { wave: 'square', amplitude: 1, hz: 10 });
    expect(a).toEqual({ ...p, extra: { wave: 'square', amplitude: 1, hz: 10 } });
    expect('extra' in withExtra(a, null)).toBe(false);
  });
  it('AM: withMod。深さを省くと今の深さを保つ', () => {
    const m = withMod({ amplitude: 1, hz: 5000 }, 220);
    expect(m.mod).toEqual({ depth: 0.5, hz: 220 });
    const deep = withMod(m, 220, 0.8);
    expect(withMod(deep, 440).mod).toEqual({ depth: 0.8, hz: 440 });
    expect('mod' in withMod(m, null)).toBe(false);
  });
});

describe('計算の細かさは、合成波と AM も見る', () => {
  const board = (params: SourceParams): BoardState => ({ parts: [{ id: 'p1', type: 'acSource', x: 0, y: 0, rot: 0, params }], wires: [] });
  it('AM の周波数の 1 周期を 40 点で取る', () => {
    expect(labDtFor(1, board({ amplitude: 1, hz: 1, mod: { depth: 0.5, hz: 880 } }))).toBeCloseTo(1 / (40 * 880), 12);
  });
  it('合成波の細い方形波は 1 周期 200 点以上。計算しきれなければ注意を出す', () => {
    const p: SourceParams = { amplitude: 1, hz: 1, extra: { wave: 'square', duty: 0.25, amplitude: 1, hz: 100 } };
    expect(labDtFor(1, board(p))).toBeCloseTo(1 / 20000, 12);
    expect(labCoarseNote(2, board({ ...p, extra: { wave: 'square', duty: 0.05, amplitude: 1, hz: 1000 } }))).toContain('方形波の幅');
  });
});
