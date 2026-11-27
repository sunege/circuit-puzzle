// タイミングの面 38・39(T77): 想定解の合格・試作の数値と、通ってはいけない盤面。
import { describe, expect, it } from 'vitest';
import type { BoardState, SwitchTiming } from '../board/model';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { isTimingLocked } from './types';
import type { StageDef } from './types';
import { validateStage } from './validate';
import s38 from './data/stage38.json';
import s39 from './data/stage39.json';

const rel = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

/** 時刻 t(秒)に一番近い点の OUT の値。 */
function outAt(stage: StageDef, board: BoardState, times: number[]): number[] {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  if (!ev.sim) throw new Error('シミュレーションがありません');
  const v = readProbe(ev.sim, ev.probes[0]);
  const ts = ev.sim.times as Float64Array;
  return times.map((t) => {
    let best = 0;
    for (let i = 0; i < ts.length; i++) if (Math.abs(ts[i] - t) < Math.abs(ts[best] - t)) best = i;
    return v[best];
  });
}
/** 部品の timing を差し替えた盤。 */
function withTiming(stage: StageDef, id: string, timing: SwitchTiming): BoardState {
  return { ...stage.reference, parts: stage.reference.parts.map((p) => (p.id === id ? { ...p, timing } : p)) };
}

describe('タイミングの面 38・39 の共通', () => {
  for (const [id, raw] of [[38, s38], [39, s39]] as const) {
    it(`面 ${id}: validateStage を通り、時刻を決められる面で、想定解が精度の星つきで合格する`, () => {
      const stage = validateStage(raw);
      expect(isTimingLocked(stage)).toBe(false);
      expect(stage.practice).toBeUndefined();
      expect(stage.reference.parts.some((p) => p.timing)).toBe(true);
      const ev = evaluateBoard(stage, stage.reference);
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.stars.precision).toBe(true);
      expect([stage.goal, ...stage.hints].join('')).not.toMatch(/面 ?[0-9]/);
    });
  }
});

describe('面 38「スイッチ 2 つで階段」', () => {
  const stage = getStage(38);
  it('想定解の OUT は 0.5 s で 0 V、1.5 s で 3 V、2.5 s で 4.5 V', () => {
    const [a, b, c] = outAt(stage, stage.reference, [0.5, 1.5, 2.5]);
    expect(Math.abs(a)).toBeLessThan(0.01);
    expect(rel(b, 3)).toBeLessThan(0.01);
    expect(rel(c, 4.5)).toBeLessThan(0.01);
  });
  it('2 本とも 1 秒で閉じる盤は不合格', () => {
    const board = withTiming(stage, 'p3', { start: 0, flips: [1] });
    expect(evaluateBoard(stage, board).judge?.passed).toBe(false);
  });
});

describe('面 39「充電と放電をくり返す」', () => {
  const stage = getStage(39);
  it('想定解の OUT は 1 s で 3.16 V、2 s で 1.17 V、3 s で 3.58 V、4 s で 1.32 V', () => {
    const v = outAt(stage, stage.reference, [1, 2, 3, 4]);
    [3.16, 1.17, 3.58, 1.32].forEach((x, i) => expect(rel(v[i], x)).toBeLessThan(0.01));
  });
  it('1 回目の切り替えを 1.3 秒にずらすと不合格', () => {
    const board = withTiming(stage, 'p2', { start: 0, flips: [1.3, 2, 3] });
    expect(evaluateBoard(stage, board).judge?.passed).toBe(false);
  });
});
