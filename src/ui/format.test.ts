import { describe, expect, it } from 'vitest';
import { CAPACITOR_VALUES, RESISTOR_VALUES } from '../board/eseries';
import { formatCurrent, formatQuantity, formatSource, formatValue } from './format';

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

describe('formatSource', () => {
  it('種類・電圧の範囲・周波数', () => {
    expect(formatSource({ amplitude: 5, hz: 10 })).toBe('交流 ±5 V・10 Hz');
    expect(formatSource({ amplitude: 1, hz: 440, wave: 'pluck' })).toBe('はじいた音 1 V・440 Hz'); // T247
    expect(formatSource({ amplitude: 2.5, hz: 1, wave: 'square', offset: 2.5 })).toBe('方形波 0〜5 V・1 Hz');
    expect(formatSource({ amplitude: 1, hz: 2, wave: 'triangle' })).toBe('三角波 ±1 V・2 Hz');
    expect(formatSource({ amplitude: 1, hz: 1500, wave: 'sine', offset: -1 })).toBe('交流 -2〜0 V・1.5 kHz');
  });

  it('AM(mod)は 1 行目が「AM」で、音の行が付く', () => {
    expect(formatSource({ amplitude: 6, hz: 5000, mod: { depth: 0.5, hz: 100 } })).toBe('AM ±6 V・5 kHz\n音 100 Hz');
    expect(formatSource({ amplitude: 6, hz: 5000, mod: { depth: 0.5, hz: 100 }, extra: { amplitude: 6, hz: 8000, mod: { depth: 0.5, hz: 150 } } })).toBe(
      'AM ±6 V・5 kHz\n音 100 Hz\n＋ AM ±6 V・8 kHz・音 150 Hz',
    );
    expect(formatSource({ amplitude: 5, hz: 10, extra: { amplitude: 1, hz: 200, mod: { depth: 0.5, hz: 100 } } })).toBe(
      '混ざった波 ±5 V・10 Hz\n＋ AM ±1 V・200 Hz・音 100 Hz',
    );
  });

  it('合成波の形・中心・デューティ比', () => {
    expect(formatSource({ amplitude: 5, hz: 10, extra: { wave: 'square', amplitude: 2.5, offset: 2.5, hz: 100, duty: 0.25 } })).toBe('混ざった波 ±5 V・10 Hz\n＋ 方形波 0〜5 V・100 Hz・25%');
    expect(formatSource({ amplitude: 5, hz: 10, extra: { wave: 'saw', amplitude: 1, hz: 100, mod: { depth: 0.5, hz: 440 } } })).toBe('混ざった波 ±5 V・10 Hz\n＋ のこぎり波 AM ±1 V・100 Hz・音 440 Hz');
  });
  it('2 つ目の正弦波があれば 2 行', () => {
    expect(formatSource({ amplitude: 5, hz: 10, extra: { amplitude: 1, hz: 200 } })).toBe('混ざった波 ±5 V・10 Hz\n＋ ±1 V・200 Hz');
    expect(formatSource({ amplitude: 2, hz: 5, wave: 'square', extra: { amplitude: 0.5, hz: 100 } })).toBe(
      '方形波 ±2 V・5 Hz\n＋ ±0.5 V・100 Hz',
    );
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

describe('formatCurrent', () => {
  it('単位の境目', () => {
    expect(formatCurrent(1.2)).toBe('1.20 A');
    expect(formatCurrent(0.9995)).toBe('1.00 A');
    expect(formatCurrent(0.001)).toBe('1.00 mA');
    expect(formatCurrent(0.0045)).toBe('4.50 mA');
    expect(formatCurrent(0.000999)).toBe('999 µA');
    expect(formatCurrent(0.00012)).toBe('120 µA');
    expect(formatCurrent(0.5e-6)).toBe('< 1 µA');
  });
  it('符号は付けない', () => {
    expect(formatCurrent(-0.0045)).toBe('4.50 mA');
  });
});
