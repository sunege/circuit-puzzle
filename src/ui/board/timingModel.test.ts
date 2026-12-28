import { describe, expect, it } from 'vitest';
import { addFlip, canStepFlip, moveFlip, nearestFlip, removeFlip, segmentsOf, setStart, stepFlip, timingOfEvents } from './timingModel';

describe('segmentsOf', () => {
  it('start から flips ごとに反転して区切る', () => {
    expect(segmentsOf({ start: 0, flips: [1, 2] }, 3)).toEqual([
      { from: 0, to: 1, state: 0 },
      { from: 1, to: 2, state: 1 },
      { from: 2, to: 3, state: 0 },
    ]);
    expect(segmentsOf({ start: 1, flips: [] }, 3)).toEqual([{ from: 0, to: 3, state: 1 }]);
  });
});

describe('stepFlip', () => {
  const t = { start: 0 as const, flips: [1, 1.2] };
  it('0.1 秒ずつ動き、誤差を残さない', () => {
    expect(stepFlip({ start: 0, flips: [0.7] }, 0, 1, 3).flips).toEqual([0.8]);
    expect(stepFlip({ start: 0, flips: [0.3] }, 0, -1, 3).flips).toEqual([0.2]);
  });
  it('前後の時刻・0・観測時間を越えない', () => {
    expect(canStepFlip(t, 0, 1, 3)).toBe(true);
    expect(canStepFlip(t, 1, -1, 3)).toBe(true);
    expect(stepFlip({ start: 0, flips: [1, 1.1] }, 0, 1, 3).flips).toEqual([1, 1.1]);
    expect(stepFlip({ start: 0, flips: [0.1] }, 0, -1, 3).flips).toEqual([0.1]);
    expect(canStepFlip({ start: 0, flips: [2.9] }, 0, 1, 3)).toBe(false);
    expect(canStepFlip({ start: 0, flips: [2.9] }, 0, 1, 3.5)).toBe(true);
  });
});

describe('moveFlip', () => {
  const t = { start: 0 as const, flips: [0.7, 1.2] };
  it('0.1 秒刻みに合わせる', () => {
    expect(moveFlip(t, 0, 0.93, 2)).toEqual({ start: 0, flips: [0.9, 1.2] });
  });
  it('前後の時刻・0・観測時間の手前で止まる', () => {
    expect(moveFlip(t, 0, 1.9, 2).flips).toEqual([1.1, 1.2]);
    expect(moveFlip(t, 0, -1, 2).flips).toEqual([0.1, 1.2]);
    expect(moveFlip(t, 1, 0, 2).flips).toEqual([0.7, 0.8]);
    expect(moveFlip(t, 1, 9, 2).flips).toEqual([0.7, 1.9]);
  });
  it('動かなければ・番号がなければ元のまま', () => {
    expect(moveFlip(t, 0, 0.72, 2)).toBe(t);
    expect(moveFlip(t, 2, 1, 2)).toBe(t);
  });
});

describe('nearestFlip', () => {
  it('いちばん近い切り替えの番号', () => {
    expect(nearestFlip({ start: 0, flips: [0.7, 0.8] }, 0.71)).toBe(0);
    expect(nearestFlip({ start: 0, flips: [0.7, 0.8] }, 1.5)).toBe(1);
    expect(nearestFlip({ start: 0, flips: [] }, 1)).toBe(-1);
  });
});

describe('addFlip', () => {
  it('最後の時刻 + 0.5 秒。観測時間を越えるなら越えない最大の位置', () => {
    expect(addFlip({ start: 0, flips: [1] }, 3)?.flips).toEqual([1, 1.5]);
    expect(addFlip({ start: 0, flips: [] }, 3)?.flips).toEqual([0.5]);
    expect(addFlip({ start: 0, flips: [2.8] }, 3)?.flips).toEqual([2.8, 2.9]);
    expect(addFlip({ start: 0, flips: [2.9] }, 3)).toBeNull();
  });
  it('4 個あれば足せない', () => {
    expect(addFlip({ start: 0, flips: [0.5, 1, 1.5, 2] }, 3)).toBeNull();
  });
});

describe('removeFlip・setStart', () => {
  it('消す・最初を替える', () => {
    expect(removeFlip({ start: 0, flips: [1, 2] }, 0).flips).toEqual([2]);
    expect(setStart({ start: 0, flips: [1] }, 1)).toEqual({ start: 1, flips: [1] });
  });
});

describe('timingOfEvents', () => {
  it('面の switchEvents を timing にする', () => {
    expect(timingOfEvents('switch', { switch: [{ t: 1, closed: true }] })).toEqual({ start: 0, flips: [1] });
    expect(timingOfEvents('switch', { switch: [{ t: 0, closed: true }, { t: 2, closed: false }] })).toEqual({ start: 1, flips: [2] });
    expect(timingOfEvents('spdt', { spdt: [{ t: 2, to: 'b' }] })).toEqual({ start: 0, flips: [2] });
    expect(timingOfEvents('spdt', {})).toEqual({ start: 0, flips: [] });
  });
});
