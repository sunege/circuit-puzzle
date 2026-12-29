import { describe, expect, it } from 'vitest';
import { CAPACITOR_VALUES, LAB_CAPACITOR_VALUES } from '../board/eseries';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { trayItems } from '../ui/placement';
import { formatDuration, formatHertz, formatTime } from '../ui/format';
import { decadeTabs } from '../ui/shopModel';
import { evaluateBoard } from './evaluate';
import { LAB_STAGE, labStageFor } from './lab';
import { readProbe } from '../sim/probe';

describe('formatTime(T92)', () => {
  it('観測 1 s 未満は ms、1 s 以上は今の書き方', () => {
    expect(formatTime(0.0125, 0.02, true)).toBe('12.5 ms');
    expect(formatTime(0.025, 0.2, true)).toBe('25 ms');
    expect(formatTime(1.5, 2)).toBe('1.50 s');
    expect(formatTime(2.3141, 5)).toBe('2.31 s');
    expect(formatTime(1.5, 2, true)).toBe('1.50 s');
  });
  it('ふつうの面 0.5 s の観測は従来の書き方', () => {
    expect(formatTime(0.25, 0.5)).toBe('0.250 s');
    expect(formatTime(0.0125, 0.02)).toBe('0.013 s');
  });
  it('観測時間・周波数の文字', () => {
    expect(formatDuration(0.01)).toBe('10 ms');
    expect(formatDuration(0.5)).toBe('500 ms');
    expect(formatDuration(2)).toBe('2 s');
    expect([200, 500, 1000, 2000, 5000].map(formatHertz)).toEqual(['200 Hz', '500 Hz', '1 kHz', '2 kHz', '5 kHz']);
  });
});

describe('実験室のコンデンサの候補(T92)', () => {
  it('1 nF から始まり、CAPACITOR_VALUES をそのまま含む', () => {
    expect(LAB_CAPACITOR_VALUES[0]).toBe(1e-9);
    expect(LAB_CAPACITOR_VALUES[LAB_CAPACITOR_VALUES.length - 1]).toBe(1e-3);
    for (const v of CAPACITOR_VALUES) expect(LAB_CAPACITOR_VALUES).toContain(v);
    expect([...LAB_CAPACITOR_VALUES].sort((a, b) => a - b)).toEqual([...LAB_CAPACITOR_VALUES]);
  });
  it('実験室のトレイは 1 nF から。ふつうの面の候補は変わらない', () => {
    const save = createInitialSave();
    const items = trayItems(save, LAB_STAGE, 'capacitor');
    expect(items[0]).toBe('capacitor:1e-9');
    expect(items).toHaveLength(LAB_CAPACITOR_VALUES.length);
    expect(decadeTabs('capacitor').flatMap((t) => t.values)).toEqual([...CAPACITOR_VALUES]);
    expect(decadeTabs('capacitor', true).flatMap((t) => t.values)).toEqual([...LAB_CAPACITOR_VALUES]);
  });
});

describe('観測 0.02 s の RC(T92)', () => {
  it('方形波 1 kHz → 1 kΩ → OUT1、OUT1 → 100 nF → GND の最後の 1 周期は ±4.93 V', () => {
    const stage = labStageFor({ durationS: 0.02, cols: 15, rows: 13 });
    const board: BoardState = {
      parts: [
        { id: 'p1', type: 'acSource', x: 3, y: 10, rot: 90, params: { wave: 'square', amplitude: 5, hz: 1000 } },
        { id: 'p2', type: 'resistor', x: 5, y: 10, rot: 0, value: 1000 },
        { id: 'p3', type: 'capacitor', x: 7, y: 10, rot: 90, value: 1e-7 },
      ],
      wires: [
        { id: 'w1', from: { x: 3, y: 10 }, to: { x: 5, y: 10 } },
        { id: 'w2', from: { x: 7, y: 10 }, to: { x: 7, y: 3 } },
        { id: 'w3', from: { x: 7, y: 3 }, to: { x: 12, y: 3 } },
      ],
      markerOff: ['OUT2', 'OUT3'],
    };
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.sim?.warnings ?? []).toEqual([]);
    const v = readProbe(ev.sim!, ev.probes[0]);
    const t = ev.sim!.times;
    let max = -Infinity;
    let min = Infinity;
    for (let i = 0; i < t.length; i++) {
      if (t[i] < 0.019) continue;
      max = Math.max(max, v[i]);
      min = Math.min(min, v[i]);
    }
    expect(Math.abs(max - 4.93)).toBeLessThan(0.02);
    expect(Math.abs(min + 4.93)).toBeLessThan(0.02);
  });
});
