// 第 12 章「数学 1」(T318): データ・単元の面(700〜703)・波形の傾きと面積。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, getLesson, lessonNo } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakWaveData, waveArea, waveFigureData, waveSlope } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c11-deriv', 'c11-rules', 'c11-integ', 'c11-ftc', 'c11-exp', 'c11-ode', 'c11-osc'];

/** 単元の面 stage の、線 label を描く波形の図(最初のもの) */
function figOf(stage: number, label: string): WaveFigure {
  for (const l of allChapters()[11]!.lessons) {
    for (const c of l.cards) {
      if (!('figure' in c) || c.figure?.kind !== 'wave') continue;
      if (c.figure.stage === stage && c.figure.probes?.includes(label)) return c.figure;
    }
  }
  throw new Error(`no wave ${stage} ${label}`);
}
const dataOf = (stage: number, label: string): WaveData => {
  const f = figOf(stage, label);
  return waveFigureData(getLessonStage(f.stage), f);
};
const lineOf = (d: WaveData, label: string): Float64Array => {
  const l = d.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l.values;
};
const valueAt = (d: WaveData, label: string, t: number): number => {
  const i = Math.round(((t - d.startS) / (d.durationS - d.startS)) * (d.times.length - 1));
  return lineOf(d, label)[i]!;
};
const maxOf = (v: ArrayLike<number>): number => Math.max(...Array.from(v));
const minOf = (v: ArrayLike<number>): number => Math.min(...Array.from(v));
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};

describe('第 12 章のデータ', () => {
  it('応用編の章で、単元とカードの数', () => {
    const c11 = allChapters()[11]!;
    expect(c11.applied).toBe(true);
    expect(c11.worlds).toEqual([]);
    expect(c11.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(c11.lessons.map((l) => l.cards.length)).toEqual([8, 11, 7, 7, 8, 7, 8]);
    expect(lessonNo('c11-osc')).toBe('12-7');
  });
  it('前提の単元と、面との対応なし', () => {
    expect(getLesson('c11-deriv').prereq).toBeUndefined();
    expect(getLesson('c11-rules').prereq).toEqual(['c11-deriv']);
    expect(getLesson('c11-integ').prereq).toEqual(['c11-deriv']);
    expect(getLesson('c11-ftc').prereq).toEqual(['c11-deriv', 'c11-integ']);
    expect(getLesson('c11-exp').prereq).toEqual(['c11-rules']);
    expect(getLesson('c11-ode').prereq).toEqual(['c11-ftc', 'c11-exp']);
    expect(getLesson('c11-osc').prereq).toEqual(['c11-rules', 'c11-ode']);
    for (const id of LESSONS) expect(getLesson(id).stages, id).toEqual([]);
  });
});

describe('第 12 章の単元の面', () => {
  it('700〜703 の想定解が issues なしで解ける', () => {
    for (let id = 700; id <= 703; id++) {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.sim, `${id}`).toBeTruthy();
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
});

describe('第 12 章の図の数値', () => {
  it('812: 充電の傾きと電流の面積', () => {
    const v = dataOf(812, 'OUT');
    near(waveSlope(v, 'OUT', 1), 3.03, 0.02);
    near(waveSlope(v, 'OUT', 0.51), 4.94, 0.02);
    const i = dataOf(812, '電流');
    near(valueAt(i, '電流', 1), 0.303e-3, 0.02);
    near(waveArea(i, '電流', 0, 3), 0.461e-3, 0.02);
  });
  it('700: 三角の電圧から四角の電流', () => {
    near(waveSlope(dataOf(700, '電圧'), '電圧', 0.1), 20, 0.01);
    const i = lineOf(dataOf(700, '電流'), '電流');
    near(maxOf(i), 2e-3, 0.01);
    near(minOf(i), -2e-3, 0.01);
  });
  it('701: sin の電圧の電流と、4 Hz', () => {
    near(maxOf(lineOf(dataOf(701, '電流'), '電流')), 3.14e-3, 0.02);
    const card = getLesson('c11-rules').cards.find((c): c is TweakCard => c.kind === 'tweak' && c.stage === 701)!;
    const d = tweakWaveData(getLessonStage(701), card);
    const i = card.options.findIndex((o) => o.hz === 4);
    near(maxOf(d.lines[i]!.values), 12.6e-3, 0.02);
  });
  it('702: 四角の電圧からコイルの三角の電流', () => {
    const d = dataOf(702, '電流');
    near(maxOf(lineOf(d, '電流')), 49.8e-3, 0.03);
    expect(minOf(lineOf(d, '電流'))).toBeGreaterThan(-1e-3);
    near(waveSlope(d, '電流', 0.25), 0.097, 0.05);
    near(waveArea(dataOf(702, '電圧'), '電圧', 0, 0.5), 0.492, 0.02);
  });
  it('703: 揺れる電圧と電流', () => {
    const v = dataOf(703, 'OUT');
    expect(v.startS).toBe(0.45);
    expect(valueAt(v, 'OUT', 0.5)).toBeGreaterThan(4.9);
    expect(valueAt(v, 'OUT', 0.7)).toBeGreaterThan(4.9);
    expect(valueAt(v, 'OUT', 0.6)).toBeLessThan(-4.9);
    const i = lineOf(dataOf(703, '電流'), '電流');
    near(maxOf(Array.from(i, Math.abs)), 15.7e-3, 0.03);
  });
  it('814: 放電の電圧', () => {
    const d = dataOf(814, 'OUT');
    near(valueAt(d, 'OUT', 2), 4.32, 0.02);
    near(valueAt(d, 'OUT', 3), 1.59, 0.02);
  });
  it('843: 抵抗があると減っていく', () => {
    expect(Math.abs(valueAt(dataOf(843, 'OUT'), 'OUT', 1))).toBeLessThan(1);
  });
});
