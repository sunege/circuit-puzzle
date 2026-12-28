import { describe, expect, it } from 'vitest';
import type { ProbeKind } from './graphAxes';
import type { ProbeSet } from './graphProbes';
import { bitCells, bitRuns, fitAxisLabels, labLanes, labTimingMinHeight, laneAxisText, laneRange, laneReading } from './labTimingModel';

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

describe('論理値 0・1 の区間(T388)', () => {
  const N = 4001;
  const times = Float64Array.from({ length: N }, (_, i) => (i * 4) / (N - 1));
  const square = (hz: number) => Float64Array.from(times, (x) => ((x * hz) % 1 < 0.5 ? 5 : 0));
  const win = { t0: 0, t1: 4 };
  const min = (16 / 300) * 4; // 幅 300 px で 16 px
  const cells = (...waves: Float64Array[]) => bitCells(waves.map((v) => bitRuns(times, v, win)), win, min);
  const texts = (lane: readonly { text: string }[]): string => lane.map((c) => c.text).join(' ');

  it('状態が変わらない区間に分け、端は窓の端まで伸ばす', () => {
    const runs = bitRuns(times, square(0.5), win).filter((r) => r.t1 > r.t0);
    expect(runs.map((r) => r.text).join('')).toBe('1010');
    runs.forEach((r, i) => {
      expect(r.t0).toBeCloseTo(i, 2);
      expect(r.t1).toBeCloseTo(i + 1, 2);
    });
    expect(bitRuns(times, square(0.5), { t0: 0.5, t1: 1.5 }).map((r) => [r.text, r.t0, r.t1])).toEqual([['1', 0.5, 1], ['0', 1, 1.5]]);
  });

  it('0.25 Hz と 0.5 Hz: 2 段とも同じ時刻にそろい、縦に読むと真理値表の行', () => {
    const { spans, cells: [a, b] } = cells(square(0.25), square(0.5));
    expect(spans).toHaveLength(4);
    expect(texts(a)).toBe('1 1 0 0');
    expect(texts(b)).toBe('1 0 1 0');
    expect(a.map((c) => c.t)).toEqual(b.map((c) => c.t));
    a.forEach((c, i) => expect(c.t).toBeCloseTo(i + 0.5, 2));
  });

  it('20 Hz と 0.5 Hz: 速い段には出さず、ゆっくりした段はその段だけの区間の中央', () => {
    const { spans, cells: [fast, slow] } = cells(square(20), square(0.5));
    expect(spans).toEqual([]);
    expect(fast).toEqual([]);
    expect(texts(slow)).toBe('1 0 1 0');
    slow.forEach((c, i) => expect(c.t).toBeCloseTo(i + 0.5, 2));
  });

  it('ずっと 0 V なら真ん中に 0 が 1 つ。1.5〜3.5 V の間は ?', () => {
    expect(cells(new Float64Array(N)).cells[0]).toEqual([{ t: 2, text: '0' }]);
    expect(cells(new Float64Array(N).fill(2.5)).cells[0]).toEqual([{ t: 2, text: '?' }]);
    // 0 → 2.5 V → 5 V: 間の長い区間だけ ?
    const step = Float64Array.from(times, (x) => (x < 1 ? 0 : x < 3 ? 2.5 : 5));
    expect(texts(cells(step).cells[0])).toBe('0 ? 1');
  });

  it('論理値を出す間は、電圧の段の範囲に 0〜5 V を含める(電流の段は変えない)', () => {
    expect(laneRange([[0, 2]], 'voltage', true)).toEqual({ lo: 0, hi: 5 });
    expect(laneRange([[-1, 9]], 'voltage', true)).toEqual({ lo: -1, hi: 9 });
    expect(laneRange([[0, 1e-3]], 'current', true)).toEqual({ lo: 0, hi: 1e-3 });
  });
});
