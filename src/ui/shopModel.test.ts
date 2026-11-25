import { describe, expect, it } from 'vitest';
import type { StageDef } from '../stages/types';
import { createInitialSave } from '../game/progress';
import type { SaveData } from '../game/progress';
import { getStage } from '../stages';
import { decadeIndexOf, decadeTabs, initialShopType, ownedChipText, ownedGroups, SHOP_TYPES, usableInStage } from './shopModel';

describe('decadeTabs', () => {
  it('抵抗は 24 個ずつ 5 桁と 1 MΩ', () => {
    const tabs = decadeTabs('resistor');
    expect(tabs.map((t) => t.label)).toEqual(['10 Ω台', '100 Ω台', '1 kΩ台', '10 kΩ台', '100 kΩ台', '1 MΩ']);
    expect(tabs.map((t) => t.values.length)).toEqual([24, 24, 24, 24, 24, 1]);
    const k = tabs[2]?.values ?? [];
    expect(k[0]).toBe(1000);
    expect(k[23]).toBe(9100);
  });

  it('コンデンサは 6 個ずつ 4 桁と 1000 µF', () => {
    const tabs = decadeTabs('capacitor');
    expect(tabs.map((t) => t.values.length)).toEqual([6, 6, 6, 6, 1]);
    expect(tabs[4]?.label).toBe('1000 µF');
  });

  it('インダクタは 6 個ずつ 4 桁と 10 H(T44)', () => {
    const tabs = decadeTabs('inductor');
    expect(tabs.map((t) => t.label)).toEqual(['1 mH台', '10 mH台', '100 mH台', '1 H台', '10 H']);
    expect(tabs.map((t) => t.values.length)).toEqual([6, 6, 6, 6, 1]);
    expect(decadeIndexOf('inductor', 0.47)).toBe(2);
  });

  it('電池はタブ 1 つ、値のない種類はなし', () => {
    expect(decadeTabs('battery')).toEqual([{ label: '', values: [1.5, 3, 5, 9] }]);
    expect(decadeTabs('switch')).toEqual([]);
  });

  it('値の入っている桁を返す', () => {
    expect(decadeIndexOf('resistor', 20000)).toBe(3);
    expect(decadeIndexOf('capacitor', 1e-3)).toBe(4);
  });
});

describe('ownedGroups', () => {
  it('種類ごと・値の小さい順にまとめる', () => {
    const save: SaveData = { ...createInitialSave(), inventory: { 'resistor:20000': 1, 'resistor:1000': 2, switch: 1, 'battery:9': 1, bogus: 3 } };
    const groups = ownedGroups(save);
    expect(groups.map((g) => g.type)).toEqual(['battery', 'resistor', 'switch']);
    expect(groups[1]?.items.map((i) => i.key)).toEqual(['resistor:1000', 'resistor:20000']);
    expect(ownedChipText('resistor', 1000, 2)).toBe('1 kΩ ×2');
    expect(ownedChipText('switch', undefined, 1)).toBe('×1');
  });
});

describe('面から来たとき(自由な面。T50)', () => {
  const free: StageDef = { ...getStage(2) };
  delete free.limits;

  it('電池以外の置ける種類はどの値でも使え、最初は抵抗を開く', () => {
    expect(usableInStage(free, 'battery', 9)).toBe(false);
    expect(usableInStage(free, 'resistor', 1800)).toBe(true);
    expect(usableInStage(free, 'opamp', undefined)).toBe(true);
    expect(initialShopType(createInitialSave(), free)).toBe('resistor');
  });
});

describe('面から来たとき', () => {
  it('面 3 では 1.8 kΩ の抵抗だけ使える', () => {
    const s3 = getStage(3);
    expect(usableInStage(s3, 'resistor', 1800)).toBe(true);
    expect(usableInStage(s3, 'resistor', 1000)).toBe(false);
    expect(usableInStage(s3, 'battery', 9)).toBe(false);
  });

  it('手持ちの足りない種類を最初に開く', () => {
    const save = createInitialSave();
    expect(initialShopType(save, null)).toBe(SHOP_TYPES[0]);
    // 面 3: 1.8 kΩ を持っていない → 抵抗
    expect(initialShopType(save, getStage(3))).toBe('resistor');
    // 面 4: 抵抗 4 個まで、手持ちは 5 個 → 不足なし → 先頭
    expect(initialShopType(save, getStage(4))).toBe('battery');
    // 面 6: 抵抗は足りる、コンデンサ 0 → コンデンサ
    expect(initialShopType(save, getStage(6))).toBe('capacitor');
  });
});
