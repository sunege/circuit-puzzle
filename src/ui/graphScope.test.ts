import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { evaluateBoard } from '../stages/evaluate';
import { withFixedParts } from '../board/model';
import { scopeLegendItems, scopeRangeSeries, scopeTraces, shownScopeTraces } from './graphScope';
import type { ScopeLine } from './graphScope';

const stage = getStage(7);
const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
const out = stage.markers.find((m) => m.label === 'OUT') ?? { x: 0, y: 0 };
const win = { t0: 0, t1: stage.durationS };
const line = (ch: 0 | 1, point: { x: number; y: number }, hidden = false): ScopeLine => ({ ch, evaluation: ev, point, hidden, toggle: () => {}, faded: false });

describe('オシロの線(graphScope)', () => {
  it('線があるチャンネルだけ凡例の項目が出る', () => {
    const traces = scopeTraces([line(0, { x: 99, y: 99 }), line(1, out)], win, 200);
    expect(traces.map((t) => t.ch)).toEqual([1]);
    const items = scopeLegendItems(traces);
    expect(items.map((it) => it.text)).toEqual(['オシロ2']);
    expect(items[0].own?.key).toBe('scope2');
    expect(scopeLegendItems(scopeTraces(undefined, win, 200))).toEqual([]);
  });

  it('隠したチャンネルは凡例に残り(off)、線を描かず縦軸の範囲に入らない', () => {
    const traces = scopeTraces([line(0, out, true), line(1, out)], win, 200);
    expect(scopeLegendItems(traces).map((it) => it.own?.hidden)).toEqual([true, false]);
    expect(shownScopeTraces(traces).map((t) => t.ch)).toEqual([1]);
    expect(scopeRangeSeries(traces)).toHaveLength(1);
    expect(scopeRangeSeries(scopeTraces([line(0, out, true)], win, 200))).toEqual([]);
  });

  it('実験室の凡例は CH1・CH2。帯のときは見本を塗りにする(T385)', () => {
    const traces = scopeTraces([line(0, out), line(1, out)], win, 200, 100);
    expect(scopeLegendItems(traces, true).map((it) => it.text)).toEqual(['CH1', 'CH2']);
    expect(scopeLegendItems(traces, true, true).map((it) => it.own?.key)).toEqual(['scope1', 'scope2']);
    expect((traces[0].series as { min?: Float64Array }).min).toHaveLength(100);
  });
});
