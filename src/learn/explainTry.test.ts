import { describe, expect, it } from 'vitest';
import { explainTry } from './explainTry';
import { loadAllExplains } from './explain';

await loadAllExplains();

const out = (r: ReturnType<typeof explainTry>, label = 'OUT'): (typeof r.series)[number] => r.series.find((s) => s.label === label)!;

describe('explainTry(124)', () => {
  it('想定解は合格。解説の点(入力)も測る', () => {
    const r = explainTry(124, { fromS: 1, atS: [0.5] });
    expect(r.judge?.passed).toBe(true);
    expect(r.judge!.error).toBeLessThan(r.judge!.precisionLimit);
    expect(out(r).max).toBeCloseTo(6.56, 1);
    expect(out(r).min).toBeCloseTo(-0.7, 1);
    expect(out(r, '入力').max).toBeCloseTo(4, 1);
    expect(out(r).at![0]!.t).toBeCloseTo(0.5, 2);
  });

  it('ダイオードなし: T343 のテスト(山 約 3.9 V・谷 約 −4.1 V)と同じ', () => {
    const r = explainTry(124, { remove: ['p2'], fromS: 1 });
    expect(Math.abs(out(r).max - 3.9)).toBeLessThan(0.05);
    expect(Math.abs(out(r).min + 4.1)).toBeLessThan(0.05);
    expect(r.judge?.passed).toBe(false);
  });

  it('値・配線・点を変える', () => {
    expect(Math.abs(out(explainTry(124, { set: { p3: 10000 }, fromS: 1 })).max - 3.4)).toBeLessThan(0.05);
    expect(explainTry(124, { removeWires: ['w6'] }).judge?.passed).toBe(false);
    expect(explainTry(124, { points: [{ label: '点', x: 2, y: 8 }] }).series.map((s) => s.label)).toContain('点');
  });

  it('できない変更は理由を返す', () => {
    expect(() => explainTry(124, { remove: ['zz'] })).toThrow('想定解にありません');
    const bad = explainTry(124, { set: { p3: 123 } }); // 部品セットにない値
    expect(bad.judge).toBeNull();
    expect(bad.warnings.length).toBeGreaterThan(0);
  });

  it('固定の部品は外せない', () => {
    expect(() => explainTry(58, { remove: ['r1'] })).toThrow('固定');
  });
});
