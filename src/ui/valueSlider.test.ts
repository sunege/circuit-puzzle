import { describe, expect, it } from 'vitest';
import { RESISTOR_VALUES } from '../board/eseries';
import { getStage } from '../stages';
import { nearestIndex, valueCandidates } from './valueSlider';

describe('valueCandidates', () => {
  it('allowedValues があればそれだけ', () => {
    expect(valueCandidates(getStage(3), 'resistor')).toEqual([1800]);
    expect(valueCandidates(getStage(2), 'battery')).toEqual([9]);
    expect(valueCandidates(getStage(1), 'battery')).toEqual([1.5, 3, 5, 9]);
  });

  it('なければ E 系列(面 2 の抵抗は 121 段)', () => {
    expect(valueCandidates(getStage(2), 'resistor')).toBe(RESISTOR_VALUES);
    expect(valueCandidates(getStage(2), 'resistor')).toHaveLength(121);
  });

  it('値を持たない部品は空', () => {
    expect(valueCandidates(getStage(5), 'switch')).toEqual([]);
  });
});

describe('nearestIndex', () => {
  it('同じ値ならその添字', () => {
    expect(nearestIndex(RESISTOR_VALUES, 10000)).toBe(RESISTOR_VALUES.indexOf(10000));
  });

  it('候補にない値は近い方へ', () => {
    expect(nearestIndex([1.5, 3, 5, 9], 3.5)).toBe(1);
    expect(nearestIndex([1.5, 3, 5, 9], 100)).toBe(3);
  });

  it('空の候補は -1、値なしは先頭', () => {
    expect(nearestIndex([], 5)).toBe(-1);
    expect(nearestIndex([1, 2], undefined)).toBe(0);
  });
});
