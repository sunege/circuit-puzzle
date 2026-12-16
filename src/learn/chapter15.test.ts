// 第 15 章「AM ラジオ」(T327): データと波形の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { allChapters, chaptersForWorld, getLesson, lessonNo } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c15-am', 'c15-resonance', 'c15-q', 'c15-detect', 'c15-germa', 'c15-coupling', 'c15-preamp', 'c15-superhet'];

/** 単元 lessonId の n 枚目(1 から数える)のカードの波形の図 */
function figOf(lessonId: string, n: number): WaveData {
  const card = getLesson(lessonId).cards[n - 1]!;
  const fig = 'figure' in card ? card.figure : undefined;
  const wave = fig?.kind === 'pair' ? fig.figures.find((f) => f.kind === 'wave') : fig;
  if (wave?.kind !== 'wave') throw new Error(`${lessonId} の ${n} 枚目に波形の図がありません`);
  return waveFigureData(getLessonStage(wave.stage), wave as WaveFigure);
}
function tweakOf(lessonId: string, n: number): WaveData {
  const card = getLesson(lessonId).cards[n - 1] as TweakCard;
  if (card.kind !== 'tweak') throw new Error(`${lessonId} の ${n} 枚目は「動かす」ではありません`);
  return tweakWaveData(getLessonStage(card.stage), card);
}
const lineOf = (d: WaveData, label: string): Float64Array => {
  const l = d.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l.values;
};
const maxOf = (d: WaveData, label: string): number => Math.max(...Array.from(lineOf(d, label)));
const minOf = (d: WaveData, label: string): number => Math.min(...Array.from(lineOf(d, label)));
const meanOf = (d: WaveData, label: string): number => Array.from(lineOf(d, label)).reduce((a, b) => a + b, 0) / d.times.length;
/** 「動かす」の線の最大・最小を選択肢の順に */
const maxima = (d: WaveData): number[] => d.lines.map((l) => Math.max(...Array.from(l.values)));
const minima = (d: WaveData): number[] => d.lines.map((l) => Math.min(...Array.from(l.values)));
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};

describe('第 15 章のデータ', () => {
  it('応用編の章で、ワールド 11 の「学ぶ」になる', () => {
    const c15 = allChapters()[14]!;
    expect(c15.applied).toBe(true);
    expect(c15.worlds).toEqual([11]);
    expect(chaptersForWorld(11)).toEqual([c15]);
  });
  it('単元とカードの数・解ける面・前提の単元', () => {
    expect(allChapters()[14]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([9, 9, 9, 14, 6, 7, 6, 14]);
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual([[86], [86], [87, 91], [88], [89, 91], [90], [91], []]);
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c13-trig'],
      ['c13-imp', 'c11-osc'],
      ['c15-resonance', 'c13-db'],
      ['c15-am', 'c11-exp'],
      ['c15-detect'],
      ['c13-lpf'],
      ['c15-germa', 'c14-opamp'],
      ['c13-trig', 'c15-q'],
    ]);
    expect(lessonNo('c15-superhet')).toBe('15-8');
  });
});

describe('第 15 章の図の数値', () => {
  it('15-2: 共振の山(741)', () => {
    const m = maxima(tweakOf('c15-resonance', 6));
    [0.0316, 0.3055, 0.0348].forEach((v, i) => near(m[i]!, v, 0.03));
    expect(m[1]!).toBeGreaterThan(5 * m[0]!);
    expect(m[1]!).toBeGreaterThan(5 * m[2]!);
  });
  it('15-3: A 局と B 局(742)', () => {
    const d = tweakOf('c15-q', 5);
    near(maxima(d)[0]!, 1.313, 0.03);
    near(minima(d)[0]!, -1.399, 0.03);
    near(maxima(d)[1]!, 2.706, 0.03);
  });
  it('15-4: 同調後・ダイオード後・コンデンサ後の波形(743)', () => {
    const tuned = figOf('c15-detect', 1);
    expect(maxOf(tuned, '同調')).toBeGreaterThan(2.2);
    expect(Math.abs(meanOf(tuned, '同調'))).toBeLessThan(0.02); // 上下が打ち消し合う
    const diode = figOf('c15-detect', 4);
    near(maxOf(diode, 'OUT'), 1.56, 0.05);
    expect(minOf(diode, 'OUT')).toBeGreaterThan(-0.01); // 下半分がない
    near(meanOf(diode, 'OUT'), 0.204, 0.05); // 図の 301 点の平均(全点の平均は 0.218 V)
    const cap = figOf('c15-detect', 5);
    near(maxOf(cap, 'OUT'), 1.28, 0.03);
    near(minOf(cap, 'OUT'), 0.18, 0.1);
    near(meanOf(cap, 'OUT'), 0.6885, 0.03);
  });
  it('15-4: 検波の時定数(743)', () => {
    const d = tweakOf('c15-detect', 12);
    [1.442, 1.282, 1.028].forEach((v, i) => near(maxima(d)[i]!, v, 0.03));
    [0.059, 0.19, 0.521].forEach((v, i) => expect(Math.abs(minima(d)[i]! - v)).toBeLessThanOrEqual(0.02));
  });
  it('15-5: 弱い電波は検波できない(744)', () => {
    const d = figOf('c15-germa', 2);
    for (const v of lineOf(d, 'OUT')) expect(Math.abs(v)).toBeLessThan(1e-6);
  });
  it('15-6: 直流を切る(745)', () => {
    const d = figOf('c15-coupling', 1);
    near(minOf(d, '検波'), 0.3625, 0.03);
    near(maxOf(d, '検波'), 1.394, 0.03);
    near(meanOf(d, '検波'), 0.8121, 0.03);
    const plus = figOf('c15-coupling', 2);
    near(minOf(plus, '+ 入力'), -0.3264, 0.03);
    near(maxOf(plus, '+ 入力'), 0.5301, 0.03);
    const big = figOf('c15-coupling', 6); // 10 µF の OUT(直流が抜けきらない)
    expect(minOf(big, 'OUT')).toBeGreaterThan(0.1);
    near(maxOf(big, 'OUT'), 6.7, 0.05);
  });
  it('15-7: 増幅してから検波(746)', () => {
    const d = figOf('c15-preamp', 1);
    near(minOf(d, 'OUT'), 1.18, 0.03);
    near(maxOf(d, 'OUT'), 3.44, 0.03);
    near(maxOf(figOf('c15-preamp', 3), '増幅後'), 3.916, 0.03);
  });
  it('15-8: 局部発振で局を選ぶ(747)', () => {
    const m = maxima(tweakOf('c15-superhet', 11));
    near(m[0]!, 0.675, 0.03);
    near(m[1]!, 0.6396, 0.03);
    // 9 枚目の「山」の印(2.7 ms・4.7 ms): IF の振幅は A 局の声の周期 2 ms でくり返す
    const d = figOf('c15-superhet', 9);
    expect(maxOf(d, 'アンテナ')).toBeGreaterThan(2);
    const ifFig = getLesson('c15-superhet').cards[8]!;
    const pair = 'figure' in ifFig ? ifFig.figure : undefined;
    if (pair?.kind !== 'pair') throw new Error('9 枚目は 2 つの図');
    const ifd = waveFigureData(getLessonStage(747), pair.figures[1] as WaveFigure);
    const v = lineOf(ifd, 'IF');
    const ampNear = (t: number): number => Math.max(...Array.from(v).filter((_, i) => Math.abs(ifd.times[i]! - t) < 1e-4).map(Math.abs));
    for (const t of [0.0027, 0.0047]) expect(ampNear(t)).toBeGreaterThan(2 * ampNear(0.0037));
  });
});
