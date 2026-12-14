import { describe, expect, it } from 'vitest';
import { bandHalfWidth, formatRippleSummary, niceTicks, rippleSummary, switchMarks, unitOf } from './graph';
import { evaluateBoard } from '../stages/evaluate';
import { getTarget } from '../stages/target';
import { EMPTY_BOARD } from '../board/model';
import type { BoardState } from '../board/model';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';

describe('niceTicks', () => {
  it('1・2・5 刻みで範囲を覆う', () => {
    expect(niceTicks(0, 9, 5)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(-6, 6, 5)).toContain(0);
  });
  it('0 の目盛りは足し算の誤差なしの 0', () => {
    const t = niceTicks(-0.06, 0.06, 5);
    expect(t).toEqual([-0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06]);
    expect(Object.is(t[3], 0)).toBe(true);
  });
  it('幅が 0 なら 1 点だけ返す', () => {
    expect(niceTicks(3, 3)).toEqual([3]);
  });
  it('小さな値(mA 相当)でも刻みが丸まる', () => {
    const t = niceTicks(0, 0.012, 5);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeLessThanOrEqual(0.012 + 1e-12);
    expect(t.every((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-9)).toBe(true);
  });
});

describe('bandHalfWidth', () => {
  it('許容幅 × 振り幅', () => {
    expect(bandHalfWidth([0, 10], 0.05)).toBeCloseTo(0.5);
  });
  it('直流(振り幅 0)は |平均| を分母にする', () => {
    expect(bandHalfWidth([6, 6, 6], 0.05)).toBeCloseTo(0.3);
  });
  it('すべて 0 なら分母 1', () => {
    expect(bandHalfWidth([0, 0], 0.05)).toBeCloseTo(0.05);
  });
});

describe('unitOf', () => {
  it('面 3 は mA、面 1 は V', () => {
    expect(unitOf(legacyLimitStage(getStage(3))).label).toBe('mA');
    expect(unitOf(legacyLimitStage(getStage(1))).label).toBe('V');
  });
});

describe('switchMarks', () => {
  it('面 5・6 は ON、面 7 は切替、スイッチのない面は空', () => {
    expect(switchMarks(legacyLimitStage(getStage(5)))).toEqual([{ t: 1, label: 'スイッチ ON' }]);
    expect(switchMarks(legacyLimitStage(getStage(6)))).toEqual([{ t: 0.5, label: 'スイッチ ON' }]);
    expect(switchMarks(legacyLimitStage(getStage(7)))).toEqual([{ t: 2, label: '切替' }]);
    expect(switchMarks(legacyLimitStage(getStage(8)))).toEqual([]);
  });
});

function withCapacitor(stageId: number, microFarad: number): BoardState {
  const stage = getStage(stageId);
  const ref = stage.reference;
  const parts = ref.parts.map((p) => (p.type === 'capacitor' ? { ...p, value: microFarad * 1e-6 } : p));
  return { ...EMPTY_BOARD, parts: [...stage.fixedParts, ...parts], wires: ref.wires };
}

describe('rippleSummary(面 9)', () => {
  const stage = legacyLimitStage(getStage(9));
  const target = getTarget(stage);
  it('ripple でない面では null', () => {
    const s8 = legacyLimitStage(getStage(8));
    const ev = evaluateBoard(s8, { ...EMPTY_BOARD, parts: s8.fixedParts });
    expect(rippleSummary(s8, getTarget(s8), ev)).toBeNull();
  });
  it('1000 µF は平均もリップルも条件を満たす', () => {
    const r = rippleSummary(stage, target, evaluateBoard(stage, withCapacitor(9, 1000)));
    expect(r).not.toBeNull();
    expect(r!.rippleOk).toBe(true);
    expect(r!.averageOk).toBe(true);
    expect(formatRippleSummary(r!)).toContain('リップル');
  });
  it('680 µF はリップルが条件を満たさない', () => {
    const r = rippleSummary(stage, target, evaluateBoard(stage, withCapacitor(9, 680)));
    expect(r!.ripple).toBeGreaterThan(0.4);
    expect(r!.rippleOk).toBe(false);
    expect(formatRippleSummary(r!)).toContain('✗');
  });
});
