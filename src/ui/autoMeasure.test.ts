import { describe, expect, it } from 'vitest';
import { simulate } from '../sim/transient';
import type { SourceParams } from '../sim/types';
import { formatStats, measureWave } from './autoMeasure';

/** 信号源 + 1 MΩ の抵抗の節点(1)の列。 */
function source(p: SourceParams, dur = 1, dt = 1e-4) {
  const r = simulate({ nodeCount: 2, elements: [{ kind: 'acSource', id: 'V', pos: 1, neg: 0, ...p }, { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 1e6 }] }, { duration: dur, dt });
  return { times: r.times, values: r.voltages[1] };
}

describe('measureWave(T128)', () => {
  it('正弦 5 V・50 Hz', () => {
    const { times, values } = source({ amplitude: 5, hz: 50 });
    const m = measureWave(times, values, 0, 1);
    expect(m).not.toBeNull();
    expect(m?.max).toBeCloseTo(5, 1);
    expect(m?.min).toBeCloseTo(-5, 1);
    expect(m?.pp).toBeCloseTo(10, 1);
    expect(Math.abs(m?.mean ?? 1)).toBeLessThan(0.01);
    expect(m?.rms ?? 0).toBeGreaterThan(3.536 * 0.99);
    expect(m?.rms ?? 9).toBeLessThan(3.536 * 1.01);
    expect(m?.hz ?? 0).toBeGreaterThan(49.5);
    expect(m?.hz ?? 99).toBeLessThan(50.5);
  });
  it('方形波 0〜10 V・10 Hz', () => {
    const { times, values } = source({ amplitude: 5, offset: 5, hz: 10, wave: 'square' });
    const m = measureWave(times, values, 0, 1);
    expect(m?.pp ?? 0).toBeGreaterThan(9.9);
    expect(m?.mean ?? 0).toBeGreaterThan(5 * 0.98);
    expect(m?.mean ?? 9).toBeLessThan(5 * 1.02);
    expect(m?.rms ?? 0).toBeGreaterThan(7.07 * 0.98);
    expect(m?.rms ?? 99).toBeLessThan(7.07 * 1.02);
    expect(m?.hz ?? 0).toBeGreaterThan(9.9);
    expect(m?.hz ?? 99).toBeLessThan(10.1);
  });
  it('直流 3 V は周波数なし', () => {
    const r = simulate({ nodeCount: 2, elements: [{ kind: 'battery', id: 'B', pos: 1, neg: 0, volts: 3 }, { kind: 'resistor', id: 'R', a: 1, b: 0, ohms: 1e6 }] }, { duration: 1, dt: 1e-3 });
    const m = measureWave(r.times, r.voltages[1], 0, 1);
    expect(m?.pp ?? 1).toBeLessThan(1e-3);
    expect(m?.hz).toBeNull();
    expect(m?.rms).toBeCloseTo(3, 3);
  });
  it('3 周期だけの区間でも 50 Hz', () => {
    const { times, values } = source({ amplitude: 5, hz: 50 });
    const m = measureWave(times, values, 0.505, 0.565);
    expect(m?.hz ?? 0).toBeGreaterThan(49);
    expect(m?.hz ?? 99).toBeLessThan(51);
  });
  it('ステップが 2 未満なら null', () => {
    const { times, values } = source({ amplitude: 5, hz: 50 });
    expect(measureWave(times, values, 0.50001, 0.50002)).toBeNull();
  });
});

describe('formatStats', () => {
  it('6 行。周波数なしは「—」', () => {
    const rows = formatStats({ max: 5, min: -5, pp: 10, mean: 0, rms: 3.5355, hz: 50 }, 'V');
    expect(rows.map((r) => r.label)).toEqual(['最大', '最小', 'p-p', '平均', '実効値', '周波数']);
    expect(rows[5].value).toBe('50.0 Hz');
    expect(rows[1].value).toBe('−5.00 V');
    expect(formatStats({ max: 1, min: 1, pp: 0, mean: 1, rms: 1, hz: 1200 }, 'V')[5].value).toBe('1.20 kHz');
    expect(formatStats({ max: 1, min: 1, pp: 0, mean: 1, rms: 1, hz: null }, 'A')[5].value).toBe('—');
  });
});
