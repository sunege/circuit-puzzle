import { describe, expect, it } from 'vitest';
import { addPart } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { readProbe } from '../sim/probe';
import { placeCheck } from '../ui/placement';
import { labHeadParts } from '../ui/labParts';
import { evaluateBoard } from './evaluate';
import { LAB_STAGE } from './lab';
import { labAmmeterNames } from './labCurrent';
import { sweepLabels, sweepNetlist } from './labSweep';
import { typeLimitOf } from './types';

const wire = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });

/** 試作の盤: 電池 9 V → 抵抗 1 kΩ → 電流計 → OUT1(12,3)→ GND。OUT2・OUT3 は消す。 */
function series(reverse = false): BoardState {
  return {
    parts: [
      { id: 'p1', type: 'battery', x: 0, y: 8, rot: 90, value: 9 },
      { id: 'p2', type: 'resistor', x: 4, y: 3, rot: 0, value: 1000 },
      reverse ? { id: 'p3', type: 'ammeter', x: 8, y: 3, rot: 180 } : { id: 'p3', type: 'ammeter', x: 6, y: 3, rot: 0 },
    ],
    wires: [wire('w1', [0, 10], [0, 12]), wire('w2', [0, 8], [0, 3]), wire('w3', [0, 3], [4, 3]), wire('w4', [8, 3], [12, 3]), wire('w5', [12, 3], [12, 12])],
    markerOff: ['OUT2', 'OUT3'],
  };
}

describe('実験室の電流計(T183)', () => {
  it('置ける数: 実験室は 2 個、ほかの面は 0。3 個目は置けない', () => {
    expect(typeLimitOf(LAB_STAGE, 'ammeter')).toBe(2);
    let b: BoardState = { parts: [], wires: [] };
    const save = createInitialSave();
    for (let i = 0; i < 2; i++) {
      const r = placeCheck(b, LAB_STAGE, 'ammeter', 1, 1 + i * 3, save);
      expect(r.ok).toBe(true);
      if (r.ok) b = r.board;
    }
    expect(placeCheck(b, LAB_STAGE, 'ammeter', 1, 8, save).ok).toBe(false);
  });

  it('名前: 並びの順に「電流1」「電流2」、消すと詰める', () => {
    let b: BoardState = addPart({ parts: [], wires: [] }, { type: 'ammeter', x: 1, y: 1 });
    b = addPart(b, { type: 'ammeter', x: 1, y: 4 });
    expect(labAmmeterNames(b).map((n) => n.label)).toEqual(['電流1', '電流2']);
    const rest = { ...b, parts: b.parts.slice(1) };
    expect(labAmmeterNames(rest)).toEqual([{ id: b.parts[1].id, label: '電流1' }]);
  });

  it('直列: probeLabels が OUT1・電流1、電流は +8.999 mA、逆向きは負', () => {
    const ev = evaluateBoard(LAB_STAGE, series());
    expect(ev.issues).toEqual([]);
    expect(ev.probeLabels).toEqual(['OUT1', '電流1']);
    expect(ev.judge?.short).toBe(false);
    const cur = readProbe(ev.sim!, ev.probes[1]);
    expect(cur[cur.length - 1]).toBeCloseTo(0.008999, 5);
    expect(Math.abs(cur[cur.length - 1] - 0.008999) / 0.008999).toBeLessThan(1e-3);
    const rev = readProbe(evaluateBoard(LAB_STAGE, series(true)).sim!, evaluateBoard(LAB_STAGE, series(true)).probes[1]);
    expect(rev[rev.length - 1]).toBeLessThan(0);
  });

  it('電池に直接つなぐとショート。つないでいない電流計は 0 A', () => {
    const direct: BoardState = {
      parts: [
        { id: 'p1', type: 'battery', x: 0, y: 8, rot: 90, value: 9 },
        { id: 'p3', type: 'ammeter', x: 2, y: 3, rot: 0 },
      ],
      wires: [wire('w1', [0, 10], [0, 12]), wire('w2', [0, 8], [0, 3]), wire('w3', [0, 3], [2, 3]), wire('w4', [4, 3], [4, 12])],
      markerOff: ['OUT2', 'OUT3'],
    };
    expect(evaluateBoard(LAB_STAGE, direct).judge?.short).toBe(true);
    const loose: BoardState = { parts: [{ id: 'p3', type: 'ammeter', x: 4, y: 5, rot: 0 }], wires: [], markerOff: ['OUT2', 'OUT3'] };
    const ev = evaluateBoard(LAB_STAGE, loose);
    expect(ev.issues).toEqual([]);
    const cur = readProbe(ev.sim!, ev.probes[1]);
    expect(Math.max(...cur.map(Math.abs))).toBe(0);
  });

  it('OUT1〜3 と電流計 2 つ: 例外にならず probes は 5 本', () => {
    let b: BoardState = { parts: [], wires: [] };
    b = addPart(b, { type: 'ammeter', x: 1, y: 1 });
    b = addPart(b, { type: 'ammeter', x: 1, y: 4 });
    const ev = evaluateBoard(LAB_STAGE, b);
    expect(ev.issues).toEqual([]);
    expect(ev.probes).toHaveLength(5);
    expect(ev.probeLabels).toEqual(['OUT1', 'OUT2', 'OUT3', '電流1', '電流2']);
  });

  it('電圧だけ: 見出し行・周波数特性の名前に電流が入らない', () => {
    const ev = evaluateBoard(LAB_STAGE, series());
    const head = labHeadParts(LAB_STAGE, { evaluation: ev } as Parameters<typeof labHeadParts>[1]);
    expect(head.map((h) => h.text)).toHaveLength(1);
    expect(head.some((h) => h.text.includes('電流'))).toBe(false);
    expect(sweepLabels(LAB_STAGE, series())).toEqual(['OUT1']);
    expect(sweepNetlist(LAB_STAGE, series(), 'p1', 10).probes).toHaveLength(1);
  });
});
