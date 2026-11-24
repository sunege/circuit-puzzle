import { describe, expect, it } from 'vitest';
import { CAPACITOR_VALUES, RESISTOR_VALUES } from '../board/eseries';
import { formatQuantity, formatValue } from './format';

describe('formatValue', () => {
  it('電池', () => {
    expect(formatValue('battery', 9)).toBe('9 V');
    expect(formatValue('battery', 1.5)).toBe('1.5 V');
    expect(formatValue('battery', 6.5)).toBe('6.5 V');
  });

  it('抵抗は Ω・kΩ・MΩ に切り替わる', () => {
    expect(formatValue('resistor', 10)).toBe('10 Ω');
    expect(formatValue('resistor', 470)).toBe('470 Ω');
    expect(formatValue('resistor', 1000)).toBe('1 kΩ');
    expect(formatValue('resistor', 1800)).toBe('1.8 kΩ');
    expect(formatValue('resistor', 10000)).toBe('10 kΩ');
    expect(formatValue('resistor', 100000)).toBe('100 kΩ');
    expect(formatValue('resistor', 1e6)).toBe('1 MΩ');
  });

  it('コンデンサは µF で出す', () => {
    expect(formatValue('capacitor', 1e-4)).toBe('100 µF');
    expect(formatValue('capacitor', 1e-5)).toBe('10 µF');
    expect(formatValue('capacitor', 1e-7)).toBe('0.1 µF');
    expect(formatValue('capacitor', 4.7e-5)).toBe('47 µF');
    expect(formatValue('capacitor', 1e-3)).toBe('1 mF');
  });

  it('候補の値はどれも浮動小数の誤差が出ない', () => {
    for (const v of RESISTOR_VALUES) expect(formatValue('resistor', v)).toMatch(/^\d{1,3}(\.\d{1,2})? (Ω|kΩ|MΩ)$/);
    for (const v of CAPACITOR_VALUES) expect(formatValue('capacitor', v)).toMatch(/^\d{1,4}(\.\d{1,2})? (µF|mF)$/);
  });

  it('値のない素子は空文字', () => {
    expect(formatValue('switch', undefined)).toBe('');
    expect(formatValue('acSource', 5)).toBe('');
    expect(formatValue('resistor', undefined)).toBe('');
  });
});

describe('formatQuantity', () => {
  it('V は小数 1〜2 桁、電流は mA', () => {
    expect(formatQuantity(1.5, 'V')).toBe('1.5 V');
    expect(formatQuantity(0.8, 'V')).toBe('0.8 V');
    expect(formatQuantity(0.35, 'V')).toBe('0.35 V');
    expect(formatQuantity(4, 'V')).toBe('4.0 V');
    expect(formatQuantity(0.0023, 'mA')).toBe('2.3 mA');
  });
});
