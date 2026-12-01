import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { labStageFor } from './lab';
import { labRefineDt, refineLabWindow } from './labRefine';

describe('実験室の細かい計算(T129)', () => {
  it('刻み', () => {
    expect(labRefineDt(2, 2.001)).toBeCloseTo(5.0025e-6, 12);
    expect(labRefineDt(0, 1)).toBeCloseTo(1 / 4000, 12);
  });

  it('観測時間 20 s・正弦 5000 Hz の 2 s のまわりが正弦で取れる', () => {
    const stage = labStageFor({ durationS: 20, cols: 15, rows: 13 });
    // 信号源(3,10)-(3,12)→ OUT1(12,3)→ 1 MΩ(12,3)-(12,5)→ 接地(12,12)
    const board: BoardState = {
      parts: [
        { id: 'p2', type: 'acSource', x: 3, y: 10, rot: 90, params: { wave: 'sine', amplitude: 5, hz: 5000 } },
        { id: 'r1', type: 'resistor', x: 12, y: 3, rot: 90, value: 1_000_000 },
      ],
      wires: [
        { id: 'w1', from: { x: 3, y: 10 }, to: { x: 3, y: 3 } },
        { id: 'w2', from: { x: 3, y: 3 }, to: { x: 12, y: 3 } },
        { id: 'w3', from: { x: 12, y: 5 }, to: { x: 12, y: 12 } },
      ],
      markerOff: ['OUT2', 'OUT3'],
    };
    const r = refineLabWindow(stage, board, 2, 2.001);
    if ('error' in r) throw new Error(r.error);
    expect(r.dt).toBeCloseTo(5.0025e-6, 12);
    expect(r.times[0]).toBeGreaterThanOrEqual(2 - r.dt);
    const v = r.series[0];
    expect(Math.max(...v)).toBeGreaterThan(4.9);
    expect(Math.min(...v)).toBeLessThan(-4.9);
  });
});
