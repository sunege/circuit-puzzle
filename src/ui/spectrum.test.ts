import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { labStageFor } from '../stages/lab';
import { evaluateBoard } from '../stages/evaluate';
import { readProbe } from '../sim/probe';
import type { SourceParams } from '../sim/types';
import { dbv, fft, nyquist, spectrum, spectrumPeak } from './spectrum';

/** 信号源 + 1 MΩ の節点(OUT1)を観測 = 区間で測り、スペクトルを返す。 */
function measure(params: SourceParams, durationS: number) {
  const stage = labStageFor({ durationS, cols: 15, rows: 13 });
  const board: BoardState = {
    parts: [
      { id: 'p2', type: 'acSource', x: 3, y: 10, rot: 90, params },
      { id: 'r1', type: 'resistor', x: 12, y: 3, rot: 90, value: 1_000_000 },
    ],
    wires: [
      { id: 'w1', from: { x: 3, y: 10 }, to: { x: 3, y: 3 } },
      { id: 'w2', from: { x: 3, y: 3 }, to: { x: 12, y: 3 } },
      { id: 'w3', from: { x: 12, y: 5 }, to: { x: 12, y: 12 } },
    ],
    markerOff: ['OUT2', 'OUT3'],
  };
  const ev = evaluateBoard(stage, board);
  if (!ev.sim) throw new Error('sim なし');
  return spectrum(ev.sim.times, readProbe(ev.sim, ev.probes[0]), 0, durationS);
}

describe('スペクトル(T130)', () => {
  it('fft: インパルスはすべて 1', () => {
    const re = Float64Array.from([1, 0, 0, 0, 0, 0, 0, 0]);
    const im = new Float64Array(8);
    fft(re, im);
    for (let i = 0; i < 8; i++) {
      expect(re[i]).toBeCloseTo(1, 12);
      expect(im[i]).toBeCloseTo(0, 12);
    }
  });
  it('fft: 直流は 0 番だけ', () => {
    const re = new Float64Array(8).fill(1);
    const im = new Float64Array(8);
    fft(re, im);
    expect(re[0]).toBeCloseTo(8, 12);
    expect(Math.abs(re[3])).toBeLessThan(1e-12);
  });
  it('正弦 5 V・50 Hz', () => {
    const sp = measure({ wave: 'sine', amplitude: 5, hz: 50 }, 1);
    expect(sp.df).toBeCloseTo(1, 12);
    expect(Math.abs(sp.amp[50] - 5) / 5).toBeLessThan(0.005);
    expect(sp.amp[0]).toBeLessThan(0.01);
  });
  it('方形波 5 V・10 Hz は奇数倍だけ', () => {
    const sp = measure({ wave: 'square', amplitude: 5, hz: 10 }, 1);
    for (const [k, v] of [[10, 6.366], [30, 2.122], [50, 1.273]] as const) expect(Math.abs(sp.amp[k] - v) / v).toBeLessThan(0.01);
    expect(sp.amp[20]).toBeLessThan(0.01);
  });
  it('三角波 3 V・100 Hz', () => {
    const sp = measure({ wave: 'triangle', amplitude: 3, hz: 100 }, 0.1);
    expect(sp.df).toBeCloseTo(10, 9);
    expect(Math.abs(sp.amp[10] - 2.432) / 2.432).toBeLessThan(0.01);
    expect(Math.abs(sp.amp[30] - 0.27) / 0.27).toBeLessThan(0.01);
  });
  it('混ざった波', () => {
    const sp = measure({ wave: 'sine', amplitude: 2, hz: 500, extra: { amplitude: 0.5, hz: 1500 } }, 0.2);
    expect(sp.df).toBeCloseTo(5, 9);
    expect(sp.amp[100]).toBeCloseTo(1.999, 2);
    expect(sp.amp[300]).toBeCloseTo(0.499, 2);
  });
  it('dbv・nyquist・spectrumPeak', () => {
    expect(dbv(1)).toBeCloseTo(0, 12);
    expect(dbv(0)).toBeCloseTo(-120, 12);
    expect(nyquist(1e-4, 1, 8192)).toBeCloseTo(4096, 9);
    expect(nyquist(1e-3, 1, 8192)).toBeCloseTo(500, 9);
    const sp = measure({ wave: 'sine', amplitude: 5, hz: 50 }, 1);
    const pk = spectrumPeak(sp, 52.3);
    expect(pk.f).toBeCloseTo(50, 9);
    expect(pk.a).toBeCloseTo(5, 1);
  });
});
