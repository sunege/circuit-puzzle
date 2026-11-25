import { describe, expect, it } from 'vitest';
import type { JudgeResult, Target } from '../judge/judge';
import { getStage } from '../stages';
import type { StageDef } from '../stages/types';
import { clipLabel } from './graph';
import { oscillationParts, oscillationSummary, sig3 } from './oscillationParts';

const stage: StageDef = { ...getStage(8), judge: { type: 'oscillation', fromS: 0.05, tolerance: 0.05 } };
const target: Target = { samples: [], oscillation: [{ hz: 2, pp: 18 }], referenceCost: 0 };
const result = (hz: number | null, pp: number, error: number): JudgeResult => ({
  passed: error <= 0.05,
  error,
  perProbe: [error],
  oscillation: [{ hz, pp }],
  short: false,
  stars: { clear: false, precision: false, cost: false },
});

describe('oscillationParts(T49)', () => {
  it('「周波数 2.03 Hz(目標 2.00)」「振れ幅 18.0 V(目標 18.0)」', () => {
    const o = oscillationSummary(stage, target, result(2.03, 18, 0.015));
    expect(o).not.toBeNull();
    if (!o) return;
    expect(oscillationParts(o)).toEqual([
      { text: '周波数 2.03 Hz(目標 2.00)', short: '周波数 2.03 Hz', ok: true },
      { text: '振れ幅 18.0 V(目標 18.0)', short: '振れ幅 18.0 V', ok: true },
    ]);
  });

  it('発振していなければ「発振なし」で両方 ✗', () => {
    const o = oscillationSummary(stage, target, result(null, 0, 1));
    if (!o) throw new Error('summary');
    const parts = oscillationParts(o);
    expect(parts[0].text).toBe('周波数 発振なし(目標 2.00)');
    expect(parts.map((p) => p.ok)).toEqual([false, false]);
  });

  it('oscillation でない面は null', () => {
    expect(oscillationSummary(getStage(8), target, result(2, 18, 0))).toBeNull();
  });

  it('sig3', () => {
    expect(sig3(2)).toBe('2.00');
    expect(sig3(18)).toBe('18.0');
    expect(sig3(1234.4)).toBe('1234');
    expect(sig3(0.0123)).toBe('0.0123');
  });
});

describe('clipLabel(T49)', () => {
  it('1000 V 以上は kV', () => {
    expect(clipLabel(1234, 'V')).toBe('1.2 kV');
    expect(clipLabel(-2500, 'V')).toBe('-2.5 kV');
    expect(clipLabel(45.6, 'V')).toBe('45.6 V');
    expect(clipLabel(2.5, 'mA')).toBe('2.5 A');
  });
});
