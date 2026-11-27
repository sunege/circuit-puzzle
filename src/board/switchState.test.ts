import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { netlistContextOf } from '../stages/types';
import { switchStateAt } from './switchState';

const sw = { type: 'switch' as const };
const spdt = { type: 'spdt' as const };

describe('switchStateAt', () => {
  const ctx = { switchEvents: { switch: [{ t: 1, closed: true }, { t: 2, closed: false }], spdt: [{ t: 2, to: 'b' as const }] } };

  it('イベントの時刻ちょうどで適用、1e-9 より手前では適用しない', () => {
    expect(switchStateAt(sw, ctx, 1)).toEqual({ closed: true });
    expect(switchStateAt(sw, ctx, 1 - 1e-8)).toEqual({ closed: false });
    expect(switchStateAt(sw, ctx, 1 - 5e-10)).toEqual({ closed: true });
    expect(switchStateAt(sw, ctx, 2)).toEqual({ closed: false });
    expect(switchStateAt(spdt, ctx, 1.99)).toEqual({ to: 'a' });
    expect(switchStateAt(spdt, ctx, 2)).toEqual({ to: 'b' });
  });

  it('イベントがなければ開・a。ほかの部品は undefined', () => {
    expect(switchStateAt(sw, { switchEvents: {} }, 5)).toEqual({ closed: false });
    expect(switchStateAt({ type: 'resistor' }, ctx, 0)).toBeUndefined();
  });

  it('時刻を決められる面は timing から(最初: 閉・1.0 秒で開)', () => {
    const part = { type: 'switch' as const, timing: { start: 1 as const, flips: [1] } };
    expect(switchStateAt(part, {}, 0)).toEqual({ closed: true });
    expect(switchStateAt(part, {}, 1)).toEqual({ closed: false });
  });

  it('面 5 は t = 0.5 で開、t = 1.5 で閉', () => {
    const ctx5 = netlistContextOf(getStage(5));
    expect(switchStateAt(sw, ctx5, 0.5)).toEqual({ closed: false });
    expect(switchStateAt(sw, ctx5, 1.5)).toEqual({ closed: true });
  });
});
