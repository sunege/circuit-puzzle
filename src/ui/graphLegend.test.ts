import { describe, expect, it } from 'vitest';
import { placeLegend, probeLegendItem } from './graphLegend';

describe('placeLegend(T184)', () => {
  const items = ['OUT1', 'OUT2', 'OUT3', '電流1', '電流2'].map((label, p) => probeLegendItem(p, label));

  it('375 px 幅で 5 項目は折り返し、同じ行の項目は重ならず、行の右端を越えない', () => {
    const x0 = 42;
    const right = 375 - 32; // 右の mA の軸の前まで
    const reserve = 30;
    const layout = placeLegend(items, x0, right, 80, reserve, true);
    expect(layout.rows).toBeGreaterThanOrEqual(2);
    items.forEach((it, i) => {
      const { row, x } = layout.cells[i];
      const end = x + 22 + it.width;
      expect(x).toBeGreaterThanOrEqual(80);
      expect(end).toBeLessThanOrEqual(row === 0 ? right - reserve : right);
      const next = layout.cells[i + 1];
      if (next && next.row === row) expect(next.x).toBeGreaterThanOrEqual(end);
    });
  });

  it('折り返さないとき(wrap なし)は 1 行のまま', () => {
    expect(placeLegend(items, 42, 343, 80, 30).rows).toBe(1);
  });

  it('日本語の名前は字の幅で見積もる', () => {
    expect(probeLegendItem(3, '電流1').width).toBeGreaterThanOrEqual(26 + 4);
  });
});
