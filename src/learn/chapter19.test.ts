// 第 19 章「シンセサイザー 2」(T334): データと図の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage } from './chapters';
import { polesLabel } from './poles';
import { responseData } from './response';
import { getLessonStage } from './stages';
import type { LessonCard, LessonFigure } from './types';
import { sampleAt, tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c18-pwm', 'c18-vca', 'c18-env', 'c18-ping', 'c18-adsr', 'c18-mixer', 'c18-drum', 'c18-ring'];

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
const minOf = (values: Float64Array): number => Math.min(...Array.from(values));

function waveOf(lessonId: string, n: number): WaveData {
  const fig = figure(lessonId, n, 'wave');
  return waveFigureData(getLessonStage(fig.stage), fig);
}
function lineValues(data: WaveData, label: string): Float64Array {
  const line = data.lines.find((l) => l.label === label);
  if (!line) throw new Error(`線 ${label} がありません`);
  return line.values;
}
const at = (data: WaveData, label: string, t: number): number => sampleAt(data.times, lineValues(data, label), t);

function tweakData(lessonId: string, n: number): WaveData {
  const card = tweakCard(lessonId, n);
  const data = tweakWaveData(getLessonStage(card.stage), card);
  expect(data.lines).toHaveLength(card.options.length);
  return data;
}
function expectTweakMax(data: WaveData, expected: number[], rel: number): void {
  expect(data.lines).toHaveLength(expected.length);
  expected.forEach((v, i) => near(maxOf(data.lines[i]!.values), v, rel));
}

/** 応答の図の丸と、同じ時刻の線の値 */
function responsePoints(lessonId: string, n: number): { t: number; y: number; line: number }[] {
  const fig = figure(lessonId, n, 'response');
  const data = responseData(fig);
  return fig.points!.map((p) => ({ t: p.t, y: p.y, line: sampleAt(data.ts, data.curves[p.curve ?? 0]!, p.t) }));
}

describe('第 19 章のデータ', () => {
  it('応用編の章で、ワールド 13 の「学ぶ」', () => {
    const c18 = allChapters()[18]!;
    expect(c18.applied).toBe(true);
    expect(c18.worlds).toEqual([13]);
    expect(chaptersForWorld(13).map((c) => c.id)).toEqual([19]);
  });
  it('単元とカードの数・解ける面・前提の単元', () => {
    expect(allChapters()[18]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([8, 6, 8, 7, 9, 8, 8, 7]);
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual([[98], [99], [99], [100], [101], [102], [103], [104]]);
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c17-pulse'],
      ['c18-pwm'],
      ['c18-vca', 'c11-ode'],
      ['c18-env', 'c16-step'],
      ['c18-env', 'c18-ping'],
      ['c18-vca', 'c15-am'],
      ['c16-q'],
      ['c13-trig', 'c18-vca'],
    ]);
    expect(lessonNo('c18-ring')).toBe('19-8');
    expect(lessonsForStage(99).map((l) => l.id)).toEqual(['c18-vca', 'c18-env']);
  });
  it('図の種類: 表・応答の図・極・零点の図・記号', () => {
    const n: Record<string, number> = {};
    for (const l of allChapters()[18]!.lessons) {
      for (const card of l.cards) {
        if ('figure' in card && card.figure) n[card.figure.kind] = (n[card.figure.kind] ?? 0) + 1;
      }
    }
    expect(n['table']).toBe(3);
    expect(n['response']).toBe(3);
    expect(n['poles']).toBe(3);
    expect(n['symbol']).toBe(3);
  });
});

describe('第 19 章の図の数値', () => {
  it('19-1: PWM の出力の高さ(770)', () => {
    const out = lineValues(waveOf('c18-pwm', 7), 'OUT');
    near(maxOf(out), 4.543, 0.02);
    near(minOf(out), -4.549, 0.02);
  });
  it('19-3: エンベロープ(771)', () => {
    const data = waveOf('c18-env', 5);
    near(maxOf(lineValues(data, 'ENV')), 8.182, 0.02);
    near(at(data, 'ENV', 0.0591), 5.16, 0.02);
    near(at(data, 'ENV', 0.45), 3.01, 0.02);
  });
  it('19-4: ポーン(772)', () => {
    const data = waveOf('c18-ping', 3);
    near(maxOf(lineValues(data, 'ENV')), 8.998, 0.02);
    near(at(data, 'ENV', 0.15), 3.311, 0.02);
    expectTweakMax(tweakData('c18-ping', 6), [8.998, 8.981], 0.01);
  });
  it('応答の図の丸は線の上に乗る(19-4・19-5)', () => {
    for (const [id, n] of [['c18-ping', 2], ['c18-adsr', 6]] as const) {
      for (const p of responsePoints(id, n)) {
        expect(Math.abs(p.y - p.line), `${id} t = ${p.t}: ${p.y} ≒ ${p.line}`).toBeLessThanOrEqual(0.01);
      }
    }
  });
  it('19-5: ADSR(773)', () => {
    // 1 枚目は ADSR の形の挿し絵と ENV の波形を並べた図
    const first = figure('c18-adsr', 1, 'pair').figures[1];
    if (first.kind !== 'wave') throw new Error('19-5 の 1 枚目に波形がありません');
    const data = waveFigureData(getLessonStage(first.stage), first);
    near(maxOf(lineValues(data, 'ENV')), 7.286, 0.02);
    near(at(data, 'ENV', 0.35), 4.783, 0.02);
    expectTweakMax(tweakData('c18-adsr', 9), [7.286, 8.489], 0.02);
    const poles = polesLabel(figure('c18-adsr', 7, 'poles'));
    expect(poles).toContain('−7.49');
    expect(poles).toContain('−4.55');
  });
  it('19-6: ミキサーとトレモロ(774)', () => {
    const card = getLesson('c18-mixer').cards[2]!;
    const answer = card.kind === 'number' ? card.answerFigure : undefined;
    if (answer?.kind !== 'wave') throw new Error('19-6 の 3 枚目の答えの図が波形ではありません');
    const y = lineValues(waveFigureData(getLessonStage(answer.stage), answer), 'Y');
    near(minOf(y), 4.333, 0.01);
    near(maxOf(y), 7.667, 0.01);
    const data = tweakData('c18-mixer', 7);
    expectTweakMax(data, [7.667, 7, 6.279], 0.02);
    near(minOf(data.lines[0]!.values), 4.333, 0.02);
    near(minOf(data.lines[1]!.values), 2, 0.02);
    expect(Math.abs(minOf(data.lines[2]!.values) - -0.5238)).toBeLessThanOrEqual(0.03);
  });
  it('19-7: ドラム(775)', () => {
    const out = lineValues(waveOf('c18-drum', 5), 'OUT');
    near(maxOf(out), 2.799, 0.02);
    near(minOf(out), -2.381, 0.02);
    expect(polesLabel(figure('c18-drum', 3, 'poles'))).toContain('−23 ± j815');
    // それより後の点はゲームの 131 Hz と式の 130 Hz のずれで離れていくので、1 ms と 10 ms だけ
    const early = responsePoints('c18-drum', 6).filter((p) => p.t === 0.001 || p.t === 0.01);
    expect(early).toHaveLength(2);
    for (const p of early) near(p.y, p.line, 0.05);
  });
  it('19-8: リングモジュレーター(776)', () => {
    const data = waveOf('c18-ring', 7);
    near(maxOf(lineValues(data, 'ENV')), 8.999, 0.02);
    near(at(data, 'ENV', 0.27), 3.311, 0.02);
  });
});
