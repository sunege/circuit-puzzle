import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { evaluateBoard } from '../stages/evaluate';
import { addPart, EMPTY_BOARD, withFixedParts } from '../board/model';
import { clearScopePins, NO_SCOPE_PINS, scopePinCount, scopeSeries, tapScopePin } from './scopeModel';

const A = { x: 1, y: 1 };
const B = { x: 2, y: 1 };
const C = { x: 3, y: 1 };

describe('tapScopePin', () => {
  it('空いたチャンネルに CH1 → CH2 の順で入る', () => {
    const one = tapScopePin(NO_SCOPE_PINS, A);
    expect(one.ch).toEqual([A, null]);
    const two = tapScopePin(one, B);
    expect(two.ch).toEqual([A, B]);
    expect(scopePinCount(two)).toBe(2);
  });

  it('2 本あるときは先に立てたほうを移し、チャンネルの番号を保つ', () => {
    const two = tapScopePin(tapScopePin(NO_SCOPE_PINS, A), B);
    const moved = tapScopePin(two, C);
    expect(moved.ch).toEqual([C, B]); // CH1 (A) が先なので C へ
    const again = tapScopePin(moved, A);
    expect(again.ch).toEqual([C, A]); // 次に古いのは CH2 (B)
  });

  it('立っているピンを押すと外れ、空いたチャンネルに次のピンが入る', () => {
    const two = tapScopePin(tapScopePin(NO_SCOPE_PINS, A), B);
    const off = tapScopePin(two, { x: 1, y: 1 });
    expect(off.ch).toEqual([null, B]);
    expect(tapScopePin(off, C).ch).toEqual([C, B]);
    expect(clearScopePins(two)).toEqual(NO_SCOPE_PINS);
  });
});

describe('scopeSeries', () => {
  const stage = getStage(7);
  const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
  const out = stage.markers.find((m) => m.label === 'OUT');
  if (!out) throw new Error('OUT がない');
  const win = { t0: 0, t1: stage.durationS };

  it('節点のある点は、出力と同じ点の数・同じ窓の列(OUT は出力の線と同じ値)', () => {
    const series = scopeSeries(ev, out, win, 200);
    if (!series || !ev.sim) throw new Error('読めない');
    expect(series.values).toHaveLength(200);
    expect(series.t0).toBe(0);
    expect(series.t1).toBe(stage.durationS);
    const full = ev.sim.voltages[ev.pointNodes?.[`${out.x},${out.y}`] ?? -1];
    expect(series.values[0]).toBeCloseTo(full[0], 9);
    expect(series.values[199]).toBeCloseTo(full[full.length - 1], 9);
  });

  it('節点がない点・評価がない・検証エラーの盤では null', () => {
    expect(scopeSeries(ev, { x: 99, y: 99 }, win, 200)).toBeNull();
    expect(scopeSeries(null, out, win, 200)).toBeNull();
    const bad = evaluateBoard(getStage(2), addPart(EMPTY_BOARD, { type: 'resistor', x: -5, y: -5, value: 100 }));
    expect(scopeSeries(bad, { x: 0, y: 0 }, win, 200)).toBeNull();
  });
});
