import { describe, expect, it } from 'vitest';
import type { BoardState } from '../board/model';
import { timingProblem } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { labStageFor } from './lab';
import { stageExampleFile } from './labExample';
import { noteTimingOf, withNoteTiming } from './labNote';

const example = (id: number) => {
  const f = stageExampleFile(getStage(id));
  return { board: f.board, settings: f.settings };
};
const retime = (board: BoardState, timing: { start: 0 | 1; flips: number[] }): BoardState => ({
  ...board,
  parts: board.parts.map((p) => (p.timing ? { ...p, timing } : p)),
});

describe('noteTimingOf', () => {
  it('id 101・103・104', () => {
    const a = example(101);
    expect(noteTimingOf(a.board, 0.6)).toEqual({ pressS: 0.05, noteS: 0.3, tailS: 0.25 });
    const b = example(103);
    expect(noteTimingOf(b.board, 0.3)).toEqual({ pressS: 0.05, noteS: null, tailS: 0.25 });
    const c = example(104);
    expect(noteTimingOf(c.board, 0.6)?.tailS).toBeCloseTo(0.55, 9);
  });
  it('時刻のスイッチがない・形が違うと null', () => {
    expect(noteTimingOf(example(108).board, 0.6)).toBeNull();
    const a = example(101).board;
    expect(noteTimingOf(retime(a, { start: 0, flips: [0.05, 0.1, 0.2] }), 0.6)).toBeNull();
    expect(noteTimingOf(retime(a, { start: 1, flips: [0.05, 0.35] }), 0.6)).toBeNull();
  });
});

describe('withNoteTiming', () => {
  it('発音時間 1・余韻 0.25', () => {
    const a = example(101);
    const r = withNoteTiming(a.board, a.settings, 1, 0.25);
    if ('error' in r) throw new Error(r.error);
    expect(r.settings.durationS).toBe(1.3);
    expect(r.settings.dtS).toBeUndefined();
    for (const p of r.board.parts.filter((x) => x.timing)) {
      expect(p.timing?.flips).toEqual([0.05, 1.05]);
      expect(timingProblem(p.timing, r.settings.durationS)).toBeNull();
    }
  });
  it('発音時間 2・余韻 1 は 3.05 s', () => {
    const a = example(101);
    const r = withNoteTiming(a.board, a.settings, 2, 1);
    if ('error' in r) throw new Error(r.error);
    expect(r.settings.durationS).toBe(3.05);
  });
  it('超えると error で元のまま', () => {
    const a = example(101);
    const board = retime(a.board, { start: 0, flips: [3, 3.3] });
    const r = withNoteTiming(board, a.settings, 1, 0.25);
    expect(r).toEqual({ error: '観測時間が 4 秒を超えます' });
    expect(noteTimingOf(board, a.settings.durationS)?.pressS).toBe(3);
  });
  it('離さない・余韻 0.5', () => {
    const a = example(101);
    const r = withNoteTiming(a.board, a.settings, null, 0.5);
    if ('error' in r) throw new Error(r.error);
    expect(r.settings.durationS).toBe(0.55);
    expect(r.board.parts.find((p) => p.timing)?.timing?.flips).toEqual([0.05]);
  });
  it('発音時間 2・余韻 1 の id 101 の回路例が計算できる', () => {
    const a = example(101);
    const r = withNoteTiming(a.board, a.settings, 2, 1);
    if ('error' in r) throw new Error(r.error);
    const stage = labStageFor(r.settings);
    const res = evaluateBoard(stage, r.board);
    expect(res.issues).toEqual([]);
    expect(res.sim).not.toBeNull(); // 実験室は合否がないので、計算が通ることを見る
  });
});
