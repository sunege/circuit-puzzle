import { describe, expect, it } from 'vitest';
import { parseSave } from './save';

/** version 4 のセーブ(品物ごとの個数)。 */
const v4 = (inventory: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: 4,
  coins: 100,
  inventory,
  stages: { 1: { cleared: true, stars: { clear: true, precision: false, cost: false } } },
  debutsGranted: [],
  ...extra,
});

describe('version 4 → 5(売買をやめる)', () => {
  it('持っていた品物は全部手持ちに出る。並びは初期の品物 → 種類の順・値の小さい順', () => {
    const p = parseSave(
      v4({ 'resistor:3000': 1, 'capacitor:0.0001': 1, 'resistor:1000': 2, 'battery:9': 1, 'resistor:2000': 1, 'resistor:1500': 0, 'battery:1.5': 1, 'resistor:20000': 1, 'resistor:10000': 1 }),
    );
    expect(p?.version).toBe(5);
    expect(p?.hand).toEqual(['battery:1.5', 'battery:9', 'resistor:1000', 'resistor:2000', 'resistor:10000', 'resistor:20000', 'resistor:3000', 'capacitor:0.0001']);
    expect('inventory' in (p ?? {})).toBe(false);
  });

  it('買った分だけ種類の値段でコインに戻り、無料の分(初期・debut)は戻らない', () => {
    // 初期の抵抗 1 kΩ は 2 個が無料。5 個持っていれば 3 個ぶん = 15。3 kΩ は 4 個で 20。面 3 の debut は 1.8 kΩ ×2 なので 3 個持てば 1 個ぶん = 5
    const p = parseSave(v4({ 'resistor:1000': 5, 'resistor:3000': 4, 'resistor:1800': 3, 'battery:9': 1 }, { debutsGranted: [3] }));
    expect(p?.coins).toBe(100 + 15 + 20 + 5);
    expect(p?.debutsGranted).toEqual([3]);
  });

  it('無料の数以下しか持っていない(売った)ときは戻らず、0 未満にもならない', () => {
    const p = parseSave(v4({ 'resistor:1000': 1 }, { debutsGranted: [5] }));
    expect(p?.coins).toBe(100);
    expect(p?.hand).toEqual(['resistor:1000']);
  });

  it('電池は 10 コイン、debut の面のスイッチ 1 個は無料、2 個目は 20 コイン', () => {
    const p = parseSave(v4({ 'battery:5': 2, switch: 2 }, { debutsGranted: [5] }));
    expect(p?.coins).toBe(100 + 20 + 20);
    expect(p?.hand).toEqual(['battery:5', 'switch']);
  });

  it('星・クリア・面の盤・品物・見た目は残る。個数が壊れていれば拒否、正しくないキーは捨てる', () => {
    const p = parseSave(v4({ laser: 1, 'resistor:1234': 2, 'resistor:1000': 2 }, { goods: ['calc'] }));
    expect(p?.hand).toEqual(['resistor:1000']);
    expect(p?.stages[1].stars.clear).toBe(true);
    expect(p?.goods).toEqual(['calc']);
    expect(parseSave(v4({ 'battery:9': 1.5 }))).toBeNull();
  });
});
