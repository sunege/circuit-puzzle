import { describe, expect, it } from 'vitest';
import { bodeReadout, gainRange } from './graphBode';
import { DEFAULT_LAB_VIEW, effectiveMode } from './labView';

describe('bodeReadout', () => {
  it('周波数・利得・位相の読み', () => {
    expect(bodeReadout(159, -3.07, -44.5)).toBe('159 Hz −3.07 dB −44.5°');
    expect(bodeReadout(1585, 20, null)).toBe('1.58 kHz 20.00 dB');
  });
});

describe('gainRange', () => {
  it('RC 低域(0〜−36 dB)は 10 dB ごとの目盛り', () => {
    expect(gainRange([-0.03, -36])).toEqual({ lo: -40, hi: 10, step: 10 });
  });
  it('値がなければ既定', () => {
    expect(gainRange([])).toEqual({ lo: -40, hi: 20, step: 20 });
  });
  it('範囲が広いと 20 dB ごと', () => {
    expect(gainRange([0, -90]).step).toBe(20);
  });
});

describe('effectiveMode', () => {
  it('周波数特性は信号源がないと波形に戻る', () => {
    const v = { ...DEFAULT_LAB_VIEW, mode: 'bode' as const };
    expect(effectiveMode(v, 2, 0)).toBe('wave');
    expect(effectiveMode(v, 2, 1)).toBe('bode');
  });
});
