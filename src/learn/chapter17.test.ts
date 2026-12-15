// 第 17 章「シンセサイザー 1」(T333): データと図の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage } from './chapters';
import { polesLabel } from './poles';
import { spectrumFigureData } from './spectrum';
import { getLessonStage } from './stages';
import { tweakBoard } from './tweak';
import type { LessonCard, LessonFigure } from './types';
import { simSeries, tweakWaveData, waveFigureData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c17-osc', 'c17-pitch', 'c17-timbre', 'c17-pulse', 'c17-lpf', 'c17-sallen', 'c17-bandpass', 'c17-voct'];

/** 単元 lessonId の n 枚目(1 から数える)のカード本体の図 */
function figure<K extends LessonFigure['kind']>(lessonId: string, n: number, kind: K): Extract<LessonFigure, { kind: K }> {
  const card = getLesson(lessonId).cards[n - 1]!;
  const fig = 'figure' in card ? card.figure : undefined;
  if (fig?.kind !== kind) throw new Error(`${lessonId} の ${n} 枚目に ${kind} の図がありません`);
  return fig as Extract<LessonFigure, { kind: K }>;
}
function tweakCard(lessonId: string, n: number): TweakCard {
  const card = getLesson(lessonId).cards[n - 1]!;
  if (card.kind !== 'tweak') throw new Error(`${lessonId} の ${n} 枚目は「動かす」ではありません`);
  return card;
}
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};
const maxOf = (values: Float64Array): number => Math.max(...Array.from(values));

/** 「動かす」の選択肢ごとの盤の OUT の周波数。0 V を上向きに横切る時刻(0.005 s より後)の間隔から */
function outHz(card: TweakCard): number[] {
  const stage = getLessonStage(card.stage);
  return card.options.map((_, i) => {
    const ev = evaluateBoard(stage, tweakBoard(stage, card, i));
    const sim = ev.sim!;
    const { values } = simSeries(stage, ev, sim, 'OUT');
    const ups: number[] = [];
    for (let k = 1; k < values.length; k++) {
      const [a, b] = [values[k - 1]!, values[k]!];
      const [ta, tb] = [sim.times[k - 1]!, sim.times[k]!];
      if (ta > 0.005 && a < 0 && b >= 0) ups.push(ta + ((0 - a) / (b - a)) * (tb - ta));
    }
    return (ups.length - 1) / (ups[ups.length - 1]! - ups[0]!);
  });
}
/** 「動かす」の線ごとの最大を期待値と比べる */
function expectTweakMax(lessonId: string, n: number, expected: number[]): void {
  const card = tweakCard(lessonId, n);
  const d = tweakWaveData(getLessonStage(card.stage), card);
  expect(d.lines).toHaveLength(expected.length);
  expected.forEach((v, i) => near(maxOf(d.lines[i]!.values), v, 0.02));
}
/** 奇数倍(1・3・5 …)の振幅を期待値と比べる */
function expectOdd(amps: readonly number[], odd: number[]): void {
  odd.forEach((v, i) => near(amps[2 * i]!, v, 0.02));
}
function ampsOf(lessonId: string, n: number): readonly number[] {
  const fig = figure(lessonId, n, 'spectrum');
  return spectrumFigureData(getLessonStage(fig.stage), fig).amps;
}

describe('第 17 章のデータ', () => {
  it('応用編の章で、ワールド 12 の「学ぶ」', () => {
    const c17 = allChapters()[16]!;
    expect(c17.applied).toBe(true);
    expect(c17.worlds).toEqual([12]);
    expect(chaptersForWorld(12).map((c) => c.id)).toEqual([17]);
  });
  it('単元とカードの数・解ける面・前提の単元', () => {
    expect(allChapters()[16]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([8, 8, 7, 8, 8, 8, 8, 6]);
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual([[92, 93], [92, 93], [92], [94], [95], [96], [97], []]);
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c11-integ'],
      ['c17-osc'],
      ['c16-spectrum'],
      ['c17-timbre'],
      ['c17-timbre', 'c16-tf'],
      ['c17-lpf', 'c16-q'],
      ['c17-lpf', 'c16-q'],
      ['c17-pitch', 'c11-exp'],
    ]);
    expect(lessonNo('c17-voct')).toBe('17-8');
    expect(lessonsForStage(92).map((l) => l.id)).toEqual(['c17-osc', 'c17-pitch', 'c17-timbre']);
  });
  it('図の種類: スペクトルの図・極・零点の図・ボード線図', () => {
    const n: Record<string, number> = {};
    for (const l of allChapters()[16]!.lessons) {
      for (const card of l.cards) {
        if ('figure' in card && card.figure) n[card.figure.kind] = (n[card.figure.kind] ?? 0) + 1;
      }
    }
    expect(n['spectrum']).toBe(4);
    expect(n['poles']).toBe(3);
    expect(n['bode']).toBe(6);
  });
});

describe('第 17 章の図の数値', () => {
  it('17-1: 発振器の周波数と三角波の高さ(760)', () => {
    const [f13k, f4k7] = outHz(tweakCard('c17-osc', 7));
    near(f13k!, 384.6, 0.01);
    near(f4k7!, 1087, 0.01);
    const fig = figure('c17-osc', 2, 'wave');
    const tri = waveFigureData(getLessonStage(fig.stage), fig).lines.find((l) => l.label === '三角波')!;
    near(maxOf(tri.values), 4.43, 0.02);
  });
  it('17-2: つまみで周波数が変わる(761)', () => {
    const hz = outHz(tweakCard('c17-pitch', 7));
    [500, 438.6, 250].forEach((v, i) => near(hz[i]!, v, 0.01));
  });
  it('17-4: パルス波のスペクトルは 4・8 倍が抜ける(762)', () => {
    const amps = ampsOf('c17-pulse', 4);
    [8.039, 5.729, 2.764, null, 1.556, 1.908, 1.22, null].forEach((v, i) => {
      if (v === null) expect(amps[i]!, `${i + 1} 倍`).toBeLessThan(0.15);
      else near(amps[i]!, v, 0.02);
    });
  });
  it('17-5: ローパスが倍音を削る(763)', () => {
    const pair = figure('c17-lpf', 4, 'pair');
    const out = pair.figures[1]!;
    if (out.kind !== 'spectrum') throw new Error('pair の 2 つ目がスペクトルの図ではありません');
    expectOdd(spectrumFigureData(getLessonStage(out.stage), out).amps, [5.103, 0.8658, 0.3298, 0.1712, 0.1044]);
    expectTweakMax('c17-lpf', 6, [4.844, 2.095]);
  });
  it('17-6: サレン・キーの 3 倍が 1 倍より大きい(764)', () => {
    const amps = ampsOf('c17-sallen', 6);
    expectOdd(amps, [4.033, 4.454, 0.349]);
    expect(amps[2]!).toBeGreaterThan(amps[0]!);
    expectTweakMax('c17-sallen', 7, [2.597, 4.665, 8.006, 8.999]);
  });
  it('17-7: 共振で 3 倍を取り出す(765)', () => {
    expectOdd(ampsOf('c17-bandpass', 5), [0.529, 1.721, 0.239]);
    expectTweakMax('c17-bandpass', 7, [2.437, 7.353]);
  });
  it('極の読み上げ', () => {
    expect(polesLabel(figure('c17-sallen', 4, 'poles'))).toContain('−455 ± j4.52k');
    expect(polesLabel(figure('c17-sallen', 8, 'poles'))).toContain('±j4.55k');
    expect(polesLabel(figure('c17-bandpass', 2, 'poles'))).toContain('−500 ± j4.59k');
  });
});
