import { describe, expect, it } from 'vitest';
import type { ProbeKind } from './graphAxes';
import type { ProbeSet } from './graphProbes';
import { fitAxisLabels, labLanes, labTimingMinHeight, laneAxisText, laneRange, laneReading } from './labTimingModel';

const set = (labels: readonly string[], hidden: readonly string[] = []): ProbeSet => ({
  desc: labels.map((label) => ({ label, kind: (label.startsWith('電流') ? 'current' : 'voltage') as ProbeKind })),
  hidden: (p) => hidden.includes(labels[p]),
  side: () => 'left',
  current: () => undefined,
});
const names = (lanes: readonly { name: string }[]): string => lanes.map((l) => l.name).join(' ');

describe('段の並び', () => {
  const both = set(['OUT1', 'OUT2', 'OUT3', '電流1', '電流2']);
  const chs = [{ ch: 0, hidden: false }, { ch: 1, hidden: false }] as const;

  it('上から OUT → 電流計 → CH。隠した段は除く', () => {
    expect(names(labLanes({ out: both, live: both }, { measured: true, live: false }, chs))).toBe('OUT1 OUT2 OUT3 電流1 電流2 CH1 CH2');
    const some = set(['OUT1', 'OUT2', '電流1'], ['OUT1', '電流1']);
    expect(names(labLanes({ out: some, live: some }, { measured: true, live: false }, [{ ch: 0, hidden: true }, { ch: 1, hidden: false }]))).toBe('OUT2 CH2');
  });

  it('「出力」の前は、いまの回路の測定点で並べる(線を隠していても段は残す)', () => {
    const lanes = labLanes({ out: both, live: set(['OUT1', '電流1']) }, { measured: false, live: false }, []);
    expect(lanes.map((l) => [l.name, l.out, l.live])).toEqual([['OUT1', null, 0], ['電流1', null, 1]]);
  });

  it('測定のあとに足した測定点も段になり、同じ名前は 1 段にまとめる', () => {
    const lanes = labLanes({ out: set(['OUT1', '電流1']), live: set(['OUT1', 'OUT2', '電流1']) }, { measured: true, live: true }, []);
    expect(lanes.map((l) => [l.name, l.out, l.live])).toEqual([['OUT1', 0, 0], ['OUT2', null, 1], ['電流1', 1, 2]]);
  });
});

describe('段の縦の範囲', () => {
  it('0 を必ず含み、線の最小〜最大', () => {
    expect(laneRange([[8.9, 9.1]], 'voltage')).toEqual({ lo: 0, hi: 9.1 });
    expect(laneRange([[-5, -1], [2]], 'voltage')).toEqual({ lo: -5, hi: 2 });
  });

  it('20 mV・20 µA より狭ければ広げる', () => {
    expect(laneRange([[0, 1e-7]], 'voltage')).toEqual({ lo: 0, hi: 0.02 });
    expect(laneRange([[-1e-7, 0]], 'voltage')).toEqual({ lo: -0.02, hi: 0 });
    const r = laneRange([[-0.001, 0.003]], 'voltage');
    expect(r.lo).toBeCloseTo(-0.009);
    expect(r.hi).toBeCloseTo(0.011);
    expect(laneRange([[0, 1e-9]], 'current')).toEqual({ lo: 0, hi: 20e-6 });
    expect(laneRange([[0, 3e-3]], 'current')).toEqual({ lo: 0, hi: 3e-3 });
    expect(laneRange([[Number.NaN, 5]], 'voltage')).toEqual({ lo: 0, hi: 5 });
    expect(laneRange([], 'voltage')).toEqual({ lo: 0, hi: 0.02 });
  });
});

describe('軸の数字', () => {
  it('最大に単位。1 V 未満の段は mV、電流は mA', () => {
    expect(laneAxisText({ lo: 0, hi: 5 }, 'voltage')).toEqual({ hi: '5 V', lo: '0' });
    expect(laneAxisText({ lo: 0, hi: 0.02 }, 'voltage')).toEqual({ hi: '20 mV', lo: '0' });
    expect(laneAxisText({ lo: 0, hi: 3e-3 }, 'current')).toEqual({ hi: '3 mA', lo: '0' });
    expect(laneAxisText({ lo: -0.7, hi: 12.34 }, 'voltage')).toEqual({ hi: '12 V', lo: '−0.7' });
    expect(laneAxisText({ lo: -0.125, hi: 0.125 }, 'voltage')).toEqual({ hi: '125 mV', lo: '−125' });
    expect(laneAxisText({ lo: -1e-9, hi: 5 }, 'voltage').lo).toBe('0');
  });

  it('値の読みは V と mA。計算の誤差は 0', () => {
    expect(laneReading(-6.34e-12, 'current')).toEqual({ value: 0, unit: 'mA' });
    expect(laneReading(0.99e-3, 'current').value).toBeCloseTo(0.99);
    expect(laneReading(1e-7, 'voltage')).toEqual({ value: 0, unit: 'V' });
    expect(laneReading(-0.5, 'voltage')).toEqual({ value: -0.5, unit: 'V' });
  });

  it('単位の付いた最後の数字と重なる手前の数字を省く', () => {
    const at = (x: number, text: string, anchor: 'middle' | 'end' = 'middle') => ({ x, text, anchor });
    expect(fitAxisLabels([at(100, '0'), at(206, '1.5'), at(230, '2 s', 'end')]).map((l) => l.text)).toEqual(['0', '2 s']);
    expect(fitAxisLabels([at(100, '0'), at(200, '1'), at(300, '2 s')])).toHaveLength(3);
    expect(fitAxisLabels([])).toEqual([]);
  });

  it('本体の高さは段が 24 px を割らない(凡例 2 行と時間軸を足す)', () => {
    expect(labTimingMinHeight(7, 2)).toBe(38 + 18 + 24 * 7);
    expect(labTimingMinHeight(0, 1)).toBe(38 + 18 + 24);
    expect(labTimingMinHeight(7, 3)).toBe(54 + 18 + 24 * 7);
  });
});
