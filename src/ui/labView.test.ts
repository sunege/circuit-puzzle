import { describe, expect, it } from 'vitest';
import { cursorReadout, cycleCursors, moveCursor, voltToY, yToVolt, DEFAULT_LAB_VIEW, followTime, formatDiv, isHidden, panTime, TIME_DIVS, timeWindow, toggleHidden, visibleItems, VOLT_DIVS, voltRange, shiftVolt, resetVolt, spectrumWindow, zoomTime, zoomVolt } from './labView';
import type { LabGraphView } from './labView';

describe('toggleHidden', () => {
  it('2 回で元に戻る', () => {
    const once = toggleHidden(DEFAULT_LAB_VIEW, 1);
    expect(isHidden(once, 1)).toBe(true);
    expect(toggleHidden(once, 1).hidden).toEqual([false, false]);
  });
  it('長さの足りない hidden に p = 2 を押すと長さ 3', () => {
    expect(toggleHidden(DEFAULT_LAB_VIEW, 2).hidden).toEqual([false, false, true]);
  });
  it('隠した測定点を縦軸の範囲の元から外す', () => {
    const series = [[0, 1], [0, 9]];
    const view = toggleHidden(DEFAULT_LAB_VIEW, 1);
    expect(Math.max(...visibleItems(series, view).flat())).toBe(1);
    expect(Math.max(...visibleItems(series, DEFAULT_LAB_VIEW).flat())).toBe(9);
  });
});

describe('時間・電圧の拡大(T126)', () => {
  const at = (center: number, div: number): LabGraphView => ({ ...DEFAULT_LAB_VIEW, time: { center, div } });
  it('目盛りの候補は 1-2-5 の並び', () => {
    expect(TIME_DIVS[0]).toBeCloseTo(1e-5, 12);
    expect(TIME_DIVS[TIME_DIVS.length - 1]).toBe(5);
    expect(TIME_DIVS.slice(0, 4)).toEqual([1e-5, 2e-5, 5e-5, 1e-4]);
    expect(VOLT_DIVS[0]).toBe(0.001);
    expect(VOLT_DIVS[VOLT_DIVS.length - 1]).toBe(5);
    expect(VOLT_DIVS).toHaveLength(12);
  });
  it('timeWindow: center ± 5·div を 0〜観測時間に収める', () => {
    const a = timeWindow(at(2, 1e-3), 5);
    expect(a.t0).toBeCloseTo(1.995, 9);
    expect(a.t1).toBeCloseTo(2.005, 9);
    const b = timeWindow(at(0.001, 1e-3), 5);
    expect(b.t0).toBeCloseTo(0, 9);
    expect(b.t1).toBeCloseTo(0.01, 9);
    const c = timeWindow(at(4.999, 1e-3), 5);
    expect(c.t0).toBeCloseTo(4.99, 9);
    expect(c.t1).toBeCloseTo(5, 9);
    expect(timeWindow(DEFAULT_LAB_VIEW, 5)).toEqual({ t0: 0, t1: 5 });
  });
  it('zoomTime: 全体から +1 は選べる最大の div、最大から −1 は全体、最小から +1 は変わらない', () => {
    const z = zoomTime(DEFAULT_LAB_VIEW, 1, 2, 1);
    expect(z.time?.div).toBeCloseTo(0.1, 12);
    expect(z.time?.center).toBeCloseTo(1, 12);
    expect(zoomTime(z, -1, 2, 1).time).toBeNull();
    const finer = zoomTime(z, 1, 2, 1.2);
    expect(finer.time?.div).toBeCloseTo(0.05, 12);
    expect(finer.time?.center).toBeCloseTo(1.2, 12);
    const min = at(1, 1e-5);
    expect(zoomTime(min, 1, 2, 1)).toBe(min);
  });
  it('panTime: 窓の幅の半分ずつずれ、端で止まる', () => {
    const v = at(1, 0.1); // 窓 0.5〜1.5
    const r = panTime(v, 1, 2);
    expect(r.time?.center).toBeCloseTo(1.5, 9);
    expect(panTime(r, 1, 2).time?.center).toBeCloseTo(1.5, 9); // 窓 1〜2 で止まる
    const l = panTime(panTime(v, -1, 2), -1, 2);
    expect(l.time?.center).toBeCloseTo(0.5, 9);
    expect(panTime(DEFAULT_LAB_VIEW, 1, 2)).toBe(DEFAULT_LAB_VIEW);
  });
  it('followTime: 窓の外の時刻ならその時刻を中心に移す', () => {
    const v = at(1, 0.01); // 0.95〜1.05
    expect(followTime(v, 1.02, 5)).toBe(v);
    expect(followTime(v, 1.06, 5).time?.center).toBeCloseTo(1.06, 9);
    expect(followTime(v, 4.99, 5).time?.center).toBeCloseTo(4.95, 9);
  });
  it('zoomVolt: 自動から +1 は 範囲 / 8 以上の最小の div、最大から −1 は自動', () => {
    const v = zoomVolt(DEFAULT_LAB_VIEW, 1, 10); // 10 / 8 = 1.25 → 2
    expect(v.volt?.div).toBe(2);
    expect(zoomVolt(v, 1, 10).volt?.div).toBe(1);
    expect(zoomVolt(v, -1, 10).volt?.div).toBe(5);
    expect(zoomVolt({ ...DEFAULT_LAB_VIEW, volt: { div: 5, shift: 0 } }, -1, 10).volt).toBeNull();
    expect(zoomVolt(DEFAULT_LAB_VIEW, -1, 10)).toBe(DEFAULT_LAB_VIEW);
    expect(zoomVolt({ ...DEFAULT_LAB_VIEW, volt: { div: 0.001, shift: 0 } }, 1, 10).volt?.div).toBe(0.001);
  });
  it('voltRange: div 0.5・値 2.3〜2.7 → 中心 2.5、0.5〜4.5', () => {
    const r = voltRange({ ...DEFAULT_LAB_VIEW, volt: { div: 0.5, shift: 0 } }, [[2.3, 2.7]], { lo: -1, hi: 1 });
    expect(r.lo).toBeCloseTo(0.5, 9);
    expect(r.hi).toBeCloseTo(4.5, 9);
    expect(voltRange(DEFAULT_LAB_VIEW, [[2.3, 2.7]], { lo: -1, hi: 1 })).toEqual({ lo: -1, hi: 1 });
  });
  it('voltRange: shift で中心が 1 目盛りずつ動く(+ が上)', () => {
    const r = voltRange({ ...DEFAULT_LAB_VIEW, volt: { div: 0.5, shift: 2 } }, [[2.3, 2.7]], { lo: -1, hi: 1 });
    expect(r.lo).toBeCloseTo(1.5, 9);
    expect(r.hi).toBeCloseTo(5.5, 9);
    expect(voltRange({ ...DEFAULT_LAB_VIEW, volt: { div: 0.5, shift: -1 } }, [[2.3, 2.7]], { lo: -1, hi: 1 }).lo).toBeCloseTo(0, 9);
  });
  it('shiftVolt: 拡大中だけ動く。auto では何もしない。拡大を切ると shift は消え、目盛りを変えても残る', () => {
    expect(shiftVolt(DEFAULT_LAB_VIEW, 1)).toBe(DEFAULT_LAB_VIEW);
    const z = zoomVolt(DEFAULT_LAB_VIEW, 1, 10);
    expect(z.volt?.shift).toBe(0);
    const up = shiftVolt(shiftVolt(z, 1), 1);
    expect(up.volt?.shift).toBe(2);
    expect(shiftVolt(up, -1).volt?.shift).toBe(1);
    expect(zoomVolt(up, 1, 10).volt).toEqual({ div: 1, shift: 2 });
    expect(zoomVolt(up, -1, 10).volt).toEqual({ div: 5, shift: 2 });
    expect(zoomVolt({ ...DEFAULT_LAB_VIEW, volt: { div: 5, shift: 3 } }, -1, 10).volt).toBeNull();
  });
  it('formatDiv', () => {
    expect(formatDiv(1e-2, 's')).toBe('10 ms/div');
    expect(formatDiv(5e-4, 's')).toBe('500 µs/div');
    expect(formatDiv(0.2, 'V')).toBe('0.2 V/div');
    expect(formatDiv(1, 's')).toBe('1 s/div');
    expect(formatDiv(0.05, 'V')).toBe('50 mV/div');
  });
});

describe('水平カーソル(T127)', () => {
  const range = { lo: -5, hi: 5 };
  it('cycleCursors は 0 → 1 → 2 → 0', () => {
    const one = cycleCursors(DEFAULT_LAB_VIEW, range);
    expect(one.cursors).toEqual([2.5]);
    const two = cycleCursors(one, range);
    expect(two.cursors).toEqual([2.5, -2.5]);
    expect(cycleCursors(two, range).cursors).toEqual([]);
  });
  it('moveCursor は i 本目だけ変える', () => {
    const two = { ...DEFAULT_LAB_VIEW, cursors: [1, 2] };
    expect(moveCursor(two, 1, 4).cursors).toEqual([1, 4]);
    expect(moveCursor(two, 5, 4)).toBe(two);
  });
  it('cursorReadout', () => {
    expect(cursorReadout([])).toBe('');
    expect(cursorReadout([2.5])).toBe('A 2.50 V');
    expect(cursorReadout([2.5, -1.2])).toBe('A 2.50 V B −1.20 V ΔV 3.70 V');
    expect(cursorReadout([0.0005])).toBe('A 0.5 mV');
  });
  it('voltToY と yToVolt は互いに逆', () => {
    for (const v of [-5, -1.2, 0, 3.3, 5]) {
      const y = voltToY(v, 176, 22, -5, 5);
      expect(yToVolt(y, 176, 22, -5, 5)).toBeCloseTo(v, 9);
    }
    expect(voltToY(-5, 176, 22, -5, 5)).toBe(176);
    expect(voltToY(5, 176, 22, -5, 5)).toBe(22);
  });
});

describe('resetVolt(T257)', () => {
  it('電圧の拡大と上下の移動を消し、全体のときは同じ参照', () => {
    const zoomed: LabGraphView = { ...DEFAULT_LAB_VIEW, volt: { div: 0.01, shift: 2 } };
    expect(resetVolt(zoomed).volt).toBeNull();
    expect(resetVolt(DEFAULT_LAB_VIEW)).toBe(DEFAULT_LAB_VIEW);
  });
});

describe('spectrumWindow(T278)', () => {
  const v = (fftSpan: number | null): LabGraphView => ({ ...DEFAULT_LAB_VIEW, fftSpan });
  it('既定は 50 ms', () => expect(DEFAULT_LAB_VIEW.fftSpan).toBe(0.05));
  it('null なら timeWindow と同じ(全体も、拡大中も)', () => {
    expect(spectrumWindow(v(null), 0.6, 0.3)).toEqual(timeWindow(v(null), 0.6));
    const zoomed: LabGraphView = { ...v(null), time: { center: 0.3, div: 0.01 } };
    expect(spectrumWindow(zoomed, 0.6, 0.1)).toEqual(timeWindow(zoomed, 0.6));
  });
  it('観測時間 0.6・50 ms・t = 0.3 → 0.275〜0.325', () => {
    const w = spectrumWindow(v(0.05), 0.6, 0.3);
    expect(w.t0).toBeCloseTo(0.275, 9);
    expect(w.t1).toBeCloseTo(0.325, 9);
  });
  it('t = 0 → 0〜0.05(幅を保ってずらす)', () => {
    const w = spectrumWindow(v(0.05), 0.6, 0);
    expect(w.t0).toBe(0);
    expect(w.t1).toBeCloseTo(0.05, 9);
  });
  it('t = 0.6 → 0.55〜0.6', () => {
    const w = spectrumWindow(v(0.05), 0.6, 0.6);
    expect(w.t0).toBeCloseTo(0.55, 9);
    expect(w.t1).toBeCloseTo(0.6, 9);
  });
  it('観測時間 0.03・50 ms → 0〜0.03(全体)', () => {
    expect(spectrumWindow(v(0.05), 0.03, 0.01)).toEqual({ t0: 0, t1: 0.03 });
  });
});
