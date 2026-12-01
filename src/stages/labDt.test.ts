import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { evaluateBoard } from './evaluate';
import { labCoarseNote, labDtFor, labStageFor } from './lab';
import { getStage } from './index';

const source = (hz: number, extra?: { amplitude: number; hz: number }): BoardState => ({
  parts: [{ id: 'p2', type: 'acSource', x: 3, y: 10, rot: 90, params: { wave: 'sine', amplitude: 5, hz, ...(extra ? { extra } : {}) } }],
  wires: [],
});
const none: BoardState = { parts: [], wires: [] };

describe('実験室の計算の刻み(T124)', () => {
  it('labDtFor', () => {
    expect(labDtFor(2, none)).toBeCloseTo(2e-4, 12);
    expect(labDtFor(1, source(500))).toBeCloseTo(5e-5, 12);
    expect(labDtFor(1, source(1))).toBeCloseTo(1e-4, 12);
    expect(labDtFor(2, source(5000))).toBeCloseTo(2e-5, 12);
    expect(labDtFor(5, source(5000))).toBeCloseTo(5e-5, 12);
    expect(labDtFor(0.2, source(10, { amplitude: 1, hz: 1500 }))).toBeCloseTo(1 / 60000, 12);
  });
  it('labCoarseNote', () => {
    expect(labCoarseNote(2, source(5000))).toBeNull();
    expect(labCoarseNote(5, source(5000))).toContain('1 周期 4.0 点');
    expect(labCoarseNote(20, source(1000))).toContain('1 周期 5.0 点');
    expect(labCoarseNote(2, none)).toBeNull();
  });
  it('evaluateBoard は実験室だけ刻みを変える', () => {
    const lab = labStageFor({ durationS: 1, cols: 15, rows: 13 });
    expect(evaluateBoard(lab, source(500)).sim?.times.length).toBe(20001);
    const s = getStage(1);
    const ev = evaluateBoard(s, { parts: [], wires: [] });
    expect(ev.sim === null || ev.sim.times.length === Math.round(s.durationS / (s.dtS ?? 1e-3)) + 1).toBe(true);
  });
});
