import { describe, expect, it } from 'vitest';
import { BATTERY_VALUES, CAPACITOR_VALUES, RESISTOR_VALUES } from './eseries';

describe('eseries', () => {
  it('抵抗は 10 から 1e6 まで 121 個', () => {
    expect(RESISTOR_VALUES).toHaveLength(121);
    expect(RESISTOR_VALUES[0]).toBe(10);
    expect(RESISTOR_VALUES[RESISTOR_VALUES.length - 1]).toBe(1e6);
    expect(RESISTOR_VALUES).toContain(4700);
    expect(RESISTOR_VALUES).toContain(910000);
  });
  it('コンデンサは 1e-7 から 1e-3 まで 25 個、誤差なし', () => {
    expect(CAPACITOR_VALUES).toHaveLength(25);
    expect(CAPACITOR_VALUES[0]).toBe(1e-7);
    expect(CAPACITOR_VALUES[CAPACITOR_VALUES.length - 1]).toBe(1e-3);
    expect(CAPACITOR_VALUES).toContain(4.7e-5);
    expect(CAPACITOR_VALUES).toContain(1e-5);
  });
  it('昇順で重複がない', () => {
    for (const list of [RESISTOR_VALUES, CAPACITOR_VALUES, BATTERY_VALUES]) {
      for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]);
    }
  });
});
