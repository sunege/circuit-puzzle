import { describe, expect, it } from 'vitest';
import { BATTERY_VALUES, CAPACITOR_VALUES, RESISTOR_VALUES, ZENER_VALUES } from './eseries';
import { defaultItemKey, formatValue, itemKey, itemLabel, parseItemKey, partItemKey } from './items';

describe('品物のキー', () => {
  it('値を持つ種類は type:value、持たない種類は type だけ', () => {
    expect(itemKey('resistor', 10000)).toBe('resistor:10000');
    expect(itemKey('capacitor', 1e-4)).toBe('capacitor:0.0001');
    expect(itemKey('battery', 1.5)).toBe('battery:1.5');
    expect(itemKey('switch')).toBe('switch');
    expect(itemKey('diode')).toBe('diode');
    expect(itemKey('led')).toBe('led');
    expect(itemKey('zener', 5.1)).toBe('zener:5.1');
    expect(partItemKey({ type: 'resistor', value: 1800 })).toBe('resistor:1800');
    expect(partItemKey({ type: 'spdt' })).toBe('spdt');
  });

  it('キーを読むと元に戻る', () => {
    expect(parseItemKey('resistor:10000')).toEqual({ type: 'resistor', value: 10000 });
    expect(parseItemKey('capacitor:0.0001')).toEqual({ type: 'capacitor', value: 1e-4 });
    expect(parseItemKey('battery:9')).toEqual({ type: 'battery', value: 9 });
    expect(parseItemKey('switch')).toEqual({ type: 'switch' });
  });

  it('全候補値で キー → 読む → キー の往復が一致し、値は候補リストの要素そのもの', () => {
    const lists = [
      ['resistor', RESISTOR_VALUES],
      ['capacitor', CAPACITOR_VALUES],
      ['battery', BATTERY_VALUES],
      ['zener', ZENER_VALUES],
    ] as const;
    for (const [type, values] of lists) {
      for (const v of values) {
        const key = itemKey(type, v);
        const item = parseItemKey(key);
        expect(item, key).toEqual({ type, value: v });
        expect(values.includes(item?.value ?? NaN), key).toBe(true);
        expect(itemKey(type, item?.value)).toBe(key);
      }
    }
  });

  it('信号源は実験室のトレイ用に、値なしのキーだけ読める(T89)', () => {
    expect(parseItemKey('acSource')).toEqual({ type: 'acSource' });
  });

  it('不正なキーは null', () => {
    for (const bad of [
      '',
      'laser',
      'laser:1',
      'resistor', // 値が要る
      'resistor:', // 値が空
      'resistor:1234', // 候補にない
      'resistor:1e4', // 書き方が String と違う
      'resistor:10000.0',
      'resistor: 10000',
      'capacitor:0.5',
      'battery:2',
      'switch:1', // 値の要らない種類に値
      'diode:0',
      'acSource:5', // 値の要らない種類に値
      'ammeter:5', // 値の要らない種類に値(電流計そのものは実験室の品物。T183)
    ]) {
      expect(parseItemKey(bad), bad).toBeNull();
    }
  });

  it('既定の品物のキーは正しいキー', () => {
    expect(defaultItemKey('resistor')).toBe('resistor:1000');
    expect(defaultItemKey('battery')).toBe('battery:9');
    expect(defaultItemKey('switch')).toBe('switch');
    for (const t of ['battery', 'resistor', 'capacitor', 'inductor', 'switch', 'spdt', 'diode'] as const) {
      expect(parseItemKey(defaultItemKey(t)), t).not.toBeNull();
    }
  });
});

describe('itemLabel', () => {
  it('「抵抗 10 kΩ」「スイッチ」の形(UI の formatValue と同じ書式)', () => {
    expect(itemLabel('resistor:10000')).toBe('抵抗 10 kΩ');
    expect(itemLabel('zener:5.1')).toBe('ツェナー 5.1 V');
    expect(itemLabel('led')).toBe('LED');
    expect(itemLabel('npn')).toBe('トランジスタ');
    expect(itemLabel('opamp')).toBe('オペアンプ');
    expect(defaultItemKey('zener')).toBe('zener:5.1');
    expect(itemLabel('resistor:1800')).toBe('抵抗 1.8 kΩ');
    expect(itemLabel('resistor:1000000')).toBe('抵抗 1 MΩ');
    expect(itemLabel('capacitor:0.0001')).toBe('コンデンサ 100 µF');
    expect(itemLabel('capacitor:1e-7')).toBe('コンデンサ 0.1 µF');
    expect(itemLabel('battery:1.5')).toBe('電池 1.5 V');
    expect(itemLabel('switch')).toBe('スイッチ');
    expect(itemLabel('spdt')).toBe('切替スイッチ');
    expect(itemLabel('inductor:0.001')).toBe('インダクタ 1 mH');
    expect(itemLabel('inductor:0.47')).toBe('インダクタ 470 mH');
    expect(formatValue('inductor', 8.8e-5)).toBe('88 µH'); // 固定部品だけの値(T223)
    expect(itemLabel('inductor:10')).toBe('インダクタ 10 H');
    expect(itemLabel('inductor:2.2')).toBe('インダクタ 2.2 H');
    expect(parseItemKey('inductor:0.0022')).toEqual({ type: 'inductor', value: 0.0022 });
    expect(parseItemKey('inductor')).toBeNull();
  });
});
