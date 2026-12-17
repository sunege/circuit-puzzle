// 第 11 章「回路の定理」(T337): データと単元の面(704〜709・723・724)。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, getLesson, lessonNo } from './chapters';
import { editParts } from './figure';
import { getLessonStage } from './stages';

const LESSONS = ['th-nodes', 'th-super', 'th-source', 'th-thevenin', 'th-norton', 'th-bridge', 'th-maxpower'];
const STAGES = [704, 705, 706, 707, 708, 709, 723, 724];

/** 相対誤差 ±0.5% の内側(0 は 5 µA 以内) */
const near = (actual: number, expected: number): void => {
  const tol = expected === 0 ? 5e-6 : Math.abs(expected) * 0.005;
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(tol);
};

/** 面 id の想定解を、部品を外す(remove)・値を差し替える(set)をしてから評価する */
function run(id: number, set: Readonly<Record<string, number>> = {}, remove: string[] = []) {
  const stage = getLessonStage(id);
  const board = editParts(withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires), remove, set);
  return evaluateBoard(stage, board);
}

/** 測定点の並びの順の、最後の時刻の値 */
function values(id: number, set: Readonly<Record<string, number>> = {}, remove: string[] = []): number[] {
  const ev = run(id, set, remove);
  return ev.probes.map((p) => {
    const series = readProbe(ev.sim!, p);
    return series[series.length - 1]!;
  });
}

function expectValues(actual: number[], expected: number[]): void {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((v, i) => near(actual[i]!, v));
}

describe('第 11 章のデータ', () => {
  it('応用編の章で、単元とカードの数', () => {
    const chapter = allChapters()[10]!;
    expect(chapter.applied).toBe(true);
    expect(chapter.worlds).toEqual([]);
    expect(chapter.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(chapter.lessons.map((l) => l.cards.length)).toEqual([8, 8, 9, 9, 8, 8, 9]);
    for (const id of LESSONS) expect(getLesson(id).stages, id).toEqual([]);
  });
  it('前提の単元', () => {
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c1-kirchhoff'],
      ['th-nodes'],
      ['c1-divider'],
      ['th-super', 'th-source'],
      ['th-thevenin'],
      ['th-thevenin'],
      ['th-super', 'th-thevenin'],
    ]);
  });
  it('ずれた番号', () => {
    expect(lessonNo('th-maxpower')).toBe('11-7');
    expect(lessonNo('c11-deriv')).toBe('12-1');
    expect(lessonNo('c18-ring')).toBe('19-8');
  });
});

describe('第 11 章の単元の面', () => {
  it.each(STAGES)('%i の想定解が issues なしで解ける', (id) => {
    const ev = run(id);
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toHaveLength(0);
    expect(ev.hot).toHaveLength(0);
    expect(ev.judge?.passed).toBe(true);
  });

  // 値の並びは OUT・I₁・I₂・I
  it.each<{ name: string; set?: Record<string, number>; remove?: string[]; expected: number[] }>([
    { name: 'そのまま', expected: [4.8, 4.2e-3, -1.8e-3, 2.4e-3] },
    { name: 'E2 = 6 V', set: { b2: 6 }, expected: [6, 3e-3, 0, 3e-3] },
    { name: 'E1 = 12 V', set: { b1: 12 }, expected: [6, 6e-3, -3e-3, 3e-3] },
    { name: '負荷を外す', remove: ['p1'], expected: [6, 3e-3, -3e-3, 0] },
  ])('704: $name', ({ set, remove, expected }) => {
    expectValues(values(704, set, remove), expected);
  });

  it('705(E1 だけ)と 706(E2 だけ)を足すと 704 になる', () => {
    const e1 = values(705);
    const e2 = values(706);
    expectValues(e1, [3.6, 5.4e-3, -3.6e-3, 1.8e-3]);
    expectValues(e2, [1.2, -1.2e-3, 1.8e-3, 0.6e-3]);
    expectValues(
      e1.map((v, i) => v + e2[i]!),
      values(704),
    );
  });

  it.each([
    { load: 250, out: 2 },
    { load: 500, out: 3 },
    { load: 1000, out: 4 },
    { load: 2000, out: 4.8 },
  ])('負荷 $load Ω で 704 と 707 の OUT が同じ', ({ load, out }) => {
    near(values(704, { p1: load })[0]!, out);
    near(values(707, { p1: load })[0]!, out);
  });

  it('723: 短絡電流', () => {
    expectValues(values(723), [9e-3, 3e-3, 12e-3]);
  });

  // 値の並びは A・B・橋の電流
  it('708: ブリッジ', () => {
    expectValues(values(708), [5.4, 3.6, 0.9e-3]);
    expectValues(values(708, {}, ['p1']).slice(0, 2), [6, 3]);
    expectValues(values(708, { r4: 4000 }), [6, 6, 0]);
  });

  it('709: ダイオードがあると重ね合わせが使えない', () => {
    // 値の並びは OUT・負荷・I
    const [, load, current] = values(709);
    near(load!, 4.223);
    near(current!, 2.11e-3);
    near(values(709, { b2: 1e-9 })[1]!, 3.03);
    near(values(709, { b1: 1e-9 })[1]!, 0.637);
  });
});
