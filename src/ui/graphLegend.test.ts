import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubSvgDocument } from './fakeSvgDoc';
import { placeLegend, probeLegendItem, standardLegendItems } from './graphLegend';

beforeEach(stubSvgDocument);
afterEach(() => vi.unstubAllGlobals());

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

describe('standardLegendItems の直前の出力(T226)', () => {
  const base = { lab: false, band: true, ripple: false, measured: true, live: true, probeLabels: [] };
  const find = (o: object) => standardLegendItems({ ...base, ...o }).find((i) => i.text === '直前の出力');
  it('previous のときだけ「直前の出力」が出て、togglePrev のときだけ押せる(probe 0)', () => {
    expect(find({ previous: true, togglePrev: true })?.probe).toBe(0);
    expect(find({ previous: true })?.probe).toBeUndefined();
    expect(find({ previous: false, togglePrev: true })).toBeUndefined();
    expect(find({ previous: true, lab: true })).toBeUndefined();
  });
  it('「あなたの出力」は押せない', () => {
    expect(standardLegendItems({ ...base, previous: true, togglePrev: true }).find((i) => i.text === 'あなたの出力')?.probe).toBeUndefined();
  });
});

describe('standardLegendItems の「いまの回路」', () => {
  const base = { lab: false, band: true, ripple: false, measured: false, live: true, probeLabels: [] };
  const find = (o: object) => standardLegendItems({ ...base, ...o }).find((i) => i.text === 'いまの回路');
  it('liveToggle があれば押せる項目(key live・隠しているか)になる。実験室でも同じ', () => {
    const toggle = (): void => {};
    expect(find({ liveToggle: { hidden: true, toggle } })?.own).toEqual({ key: 'live', hidden: true, toggle });
    expect(find({ lab: true, liveToggle: { hidden: false, toggle } })?.own?.hidden).toBe(false);
    expect(find({})?.own).toBeUndefined();
    expect(find({ live: false, liveToggle: { hidden: false, toggle } })).toBeUndefined();
  });
});

describe('音響モードの凡例(T270)', () => {
  it('測定点の項目の印は rect(通常は line)', () => {
    const base = { lab: true, band: false, ripple: false, measured: true, live: false, probeLabels: ['OUT1'] };
    expect(standardLegendItems({ ...base, labBand: true })[0].sample(0).tagName).toBe('rect');
    expect(standardLegendItems(base)[0].sample(0).tagName).toBe('line');
  });
});
