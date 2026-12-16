// 1-9「キルヒホッフの法則」(T336): 単元と単元の面(839)の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from '../stages/evaluate';
import { getLesson, lessonNo } from './chapters';
import { editParts } from './figure';
import { getLessonStage } from './stages';

/** 相対誤差 ±0.5% の内側 */
const near = (actual: number, expected: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * 0.005);
};

/** 839 の想定解(`set` で部品の値を差し替える)を評価する */
function run(set: Readonly<Record<string, number>> = {}) {
  const stage = getLessonStage(839);
  const board = editParts(withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires), [], set);
  return evaluateBoard(stage, board);
}

/** 測定点の名前ごとの、最後の時刻の値 */
function lastValues(ev: ReturnType<typeof run>): Record<string, number> {
  const sim = ev.sim!;
  return Object.fromEntries(
    ev.probeLabels.map((label, i) => {
      const series = readProbe(sim, ev.probes[i]!);
      return [label, series[series.length - 1]!];
    }),
  );
}

describe('1-9 キルヒホッフの法則', () => {
  it('番号・カードの数・前提', () => {
    const lesson = getLesson('c1-kirchhoff');
    expect(lessonNo('c1-kirchhoff')).toBe('1-9');
    expect(lesson.cards).toHaveLength(9);
    expect(lesson.stages).toEqual([]);
    expect(lesson.prereq ?? []).toEqual([]);
  });

  it('839 の想定解が issues なしで解ける', () => {
    const ev = run();
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toHaveLength(0);
    expect(ev.hot).toHaveLength(0);
    expect(ev.judge?.passed).toBe(true);
  });

  it.each([
    { p2: 6000, out: 6, total: 3e-3, a: 2e-3, b: 1e-3 },
    { p2: 3000, out: 5.4, total: 3.6e-3, a: 1.8e-3, b: 1.8e-3 },
    { p2: 1500, out: 4.5, total: 4.5e-3, a: 1.5e-3, b: 3e-3 },
  ])('道 B が $p2 Ω のときの電圧と電流', ({ p2, out, total, a, b }) => {
    const v = lastValues(run({ p2 }));
    near(v['OUT']!, out);
    near(v['全体']!, total);
    near(v['道 A']!, a);
    near(v['道 B']!, b);
    expect(Math.abs(v['全体']! - (v['道 A']! + v['道 B']!))).toBeLessThanOrEqual(1e-6);
  });
});
