import { describe, expect, it } from 'vitest';
import { CALC_TABS, calcResult, combine, divider, fieldValue, formatSi, lcPeriod, ledResistor, timeConstant } from './calcModel';

describe('回路の電卓の計算', () => {
  it('分圧: 9 V・1 kΩ・2 kΩ → 6 V', () => {
    const out = divider(9, 1e3, 2e3);
    expect(out).toBeCloseTo(6, 9);
    expect(formatSi(out, 'V')).toBe('6.00 V');
  });

  it('合成抵抗: 1 kΩ と 2 kΩ', () => {
    const c = combine(1e3, 2e3);
    expect(c.series).toBeCloseTo(3000, 6);
    expect(c.parallel).toBeCloseTo(666.67, 2);
    expect(formatSi(c.parallel, 'Ω')).toBe('667 Ω');
    expect(formatSi(c.series, 'Ω')).toBe('3.00 kΩ');
  });

  it('時定数: 10 kΩ・100 µF → τ 1 s、5τ 5 s', () => {
    const t = timeConstant(10e3, 100e-6);
    expect(t.tau).toBeCloseTo(1, 9);
    expect(t.t63).toBeCloseTo(1, 9);
    expect(t.settle).toBeCloseTo(5, 9);
    expect(formatSi(t.tau, 's')).toBe('1.00 s');
  });

  it('LC: 1 H・100 µF → 62.8 ms・15.9 Hz', () => {
    const p = lcPeriod(1, 100e-6);
    expect(p.period).toBeCloseTo(0.062832, 6);
    expect(p.freq).toBeCloseTo(15.915, 3);
    expect(formatSi(p.period, 's')).toBe('62.8 ms');
    expect(formatSi(p.freq, 'Hz')).toBe('15.9 Hz');
  });

  it('LED: 9 V・2 V・10 mA → 700 Ω・70.0 mW。足りない・0 は null', () => {
    const led = ledResistor(9, 2, 10e-3);
    expect(led?.r).toBeCloseTo(700, 6);
    expect(led?.power).toBeCloseTo(0.07, 9);
    expect(formatSi(led?.power ?? NaN, 'W')).toBe('70.0 mW');
    expect(ledResistor(9, 2, 0)).toBeNull();
    expect(ledResistor(1.5, 2, 10e-3)).toBeNull();
  });
});

describe('formatSi', () => {
  it('丸めで 1000 に届いたら次の接頭辞', () => {
    expect(formatSi(999.7, 'Ω')).toBe('1.00 kΩ');
    expect(formatSi(0.0009996, 's')).toBe('1.00 ms');
  });
  it('小さい・大きい・負・0・数でない', () => {
    expect(formatSi(4.7e-9, 'F')).toBe('4.70 nF');
    expect(formatSi(2.2e6, 'Ω')).toBe('2.20 MΩ');
    expect(formatSi(5e9, 'Ω')).toBe('5000 MΩ');
    expect(formatSi(-0.5, 'V')).toBe('−500 mV');
    expect(formatSi(0, 'V')).toBe('0.00 V');
    expect(formatSi(Infinity, 'V')).toBe('—');
  });
});

describe('タブの答え', () => {
  const tab = (id: string) => CALC_TABS.find((t) => t.id === id)!;

  it('初めの値でテストの例の答えが出る', () => {
    const rows = (id: string) => calcResult(tab(id), {});
    expect(rows('divider')).toEqual([{ label: '出力', value: '6.00 V' }]);
    expect(rows('combine')).toEqual([
      { label: '直列', value: '3.00 kΩ' },
      { label: '並列', value: '667 Ω' },
    ]);
    expect(rows('tau')).toEqual([
      { label: 'τ(63% まで)', value: '1.00 s' },
      { label: '5τ(ほぼ落ち着く)', value: '5.00 s' },
    ]);
    expect(rows('lc')).toEqual([
      { label: '周期', value: '62.8 ms' },
      { label: '周波数', value: '15.9 Hz' },
    ]);
    expect(rows('led')).toEqual([
      { label: '抵抗', value: '700 Ω' },
      { label: '抵抗の電力', value: '70.0 mW' },
    ]);
  });

  it('読めない入力・足りない電圧は理由の文', () => {
    expect(calcResult(tab('combine'), { r1: { num: '', scale: 1 } })).toBe('R1 に 0 より大きい数を入れてください');
    expect(calcResult(tab('divider'), { vin: { num: 'abc', scale: 1 } })).toBe('入力 に数を入れてください');
    expect(calcResult(tab('led'), { v: { num: '1.5', scale: 1 } })).toMatch('電池の電圧が足りません');
    expect(calcResult(tab('led'), { i: { num: '0', scale: 1e-3 } })).toMatch('0 より大きい');
  });

  it('fieldValue は倍率を掛ける', () => {
    expect(fieldValue(tab('tau').fields[1], '100', 1e-6)).toBeCloseTo(1e-4, 12);
    expect(fieldValue(tab('divider').fields[0], '-3', 1)).toBe(-3);
    expect(fieldValue(tab('tau').fields[0], '-3', 1)).toBeNull();
  });
});
