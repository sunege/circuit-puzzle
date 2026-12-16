// 第 15 章「オーディオアンプ」(T326): データと波形の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { allChapters, chaptersForWorld, getLesson, lessonNo } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakWaveData, waveArea, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c14-power', 'c14-opamp', 'c14-feedback', 'c14-follower', 'c14-crossover', 'c14-efficiency', 'c14-volume', 'c14-diff'];

/** 単元 lessonId の n 枚目(1 から数える)のカードの波形の図 */
function figOf(lessonId: string, n: number): WaveData {
  const card = getLesson(lessonId).cards[n - 1]!;
  const top = 'figure' in card ? card.figure : undefined;
  // 回路図と並べた pair なら、中の波形の図を使う
  const fig = top?.kind === 'pair' ? top.figures.find((f) => f.kind === 'wave') : top;
  if (fig?.kind !== 'wave') throw new Error(`${lessonId} の ${n} 枚目に波形の図がありません`);
  return waveFigureData(getLessonStage(fig.stage), fig as WaveFigure);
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
/** 時刻 t の値(描く点の間は線形補間。範囲は startS〜endS) */
const valueAt = (d: WaveData, label: string, t: number): number => {
  const x = ((t - d.startS) / (d.endS - d.startS)) * (d.times.length - 1);
  const i = Math.min(d.times.length - 2, Math.floor(x));
  const v = lineOf(d, label);
  return v[i]! + (v[i + 1]! - v[i]!) * (x - i);
};
const maxOf = (d: WaveData, label: string): number => Math.max(...Array.from(lineOf(d, label)));
const meanOf = (d: WaveData, label: string): number => Array.from(lineOf(d, label)).reduce((a, b) => a + b, 0) / d.times.length;
/** 「動かす」の線の最大を選択肢の順に */
const maxima = (d: WaveData): number[] => d.lines.map((l) => Math.max(...Array.from(l.values)));
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};

describe('第 15 章のデータ', () => {
  it('応用編の章で、ワールド 10 の「学ぶ」になる', () => {
    const c14 = allChapters()[14]!;
    expect(c14.applied).toBe(true);
    expect(c14.worlds).toEqual([10]);
    expect(chaptersForWorld(10)).toEqual([c14]);
  });
  it('単元とカードの数・解ける面・前提の単元', () => {
    expect(allChapters()[14]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([7, 7, 7, 7, 6, 8, 7, 8]);
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual([[80], [81], [81, 83], [82], [83], [], [84], [85]]);
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c12-rms', 'c13-db'],
      undefined,
      ['c14-opamp', 'c11-rules'],
      ['c14-opamp'],
      ['c14-feedback', 'c14-follower'],
      ['c14-follower', 'c12-bridge'],
      ['c13-db', 'c14-opamp'],
      ['c14-opamp', 'th-super'],
    ]);
    expect(lessonNo('c14-diff')).toBe('15-8');
  });
});

describe('第 15 章の図の数値', () => {
  it('15-2: 仮想短絡と非反転増幅(731)', () => {
    near(maxOf(figOf('c14-opamp', 5), 'OUT'), 1.05, 0.01);
    const m = maxima(tweakOf('c14-opamp', 6));
    [0.1, 0.285, 1.05].forEach((v, i) => near(m[i]!, v, 0.02));
  });
  it('15-4: エミッタフォロワ(732)', () => {
    near(maxOf(figOf('c14-follower', 4), 'OUT'), 1.032, 0.02);
    near(maxOf(figOf('c14-follower', 5), 'OUT'), 0.6194, 0.02);
  });
  it('15-5: 帰還の外のひずみ(734)と、輪の中に入れたとき(733)', () => {
    near(maxOf(figOf('c14-crossover', 1), 'OUT'), 0.3455, 0.02);
    const d = figOf('c14-crossover', 4);
    near(maxOf(d, 'OP 出力'), 1.763, 0.02);
    near(maxOf(d, 'OUT'), 1.05, 0.01);
    near(valueAt(d, 'OUT', 0.0021), 0.324, 0.05);
    near(valueAt(d, 'OP 出力', 0.0021), 1.028, 0.03);
  });
  it('15-5 の 3 枚目: 細かい刻み(dtS)で 0〜0.004 秒を描くと、OP 出力は 0.001 秒の前後で ±0.7 V を跳ぶ', () => {
    const d = figOf('c14-crossover', 3);
    expect(d.endS).toBeCloseTo(0.004, 9);
    near(maxOf(d, 'OUT'), 1.05, 0.01);
    near(valueAt(d, 'OP 出力', 0.00097), 0.8, 0.05); // 跳ぶ直前(0.001 秒のすぐ前後は点の間が跳びをまたぐので避ける)
    near(valueAt(d, 'OP 出力', 0.00103), -0.8, 0.05);
  });
  it('15-6: 電池の電流(735)', () => {
    const d = figOf('c14-efficiency', 1);
    near(maxOf(d, '電池の電流'), 0.13, 0.02);
    near(meanOf(d, '電池の電流'), 40.89e-3, 0.02);
    near(waveArea(figOf('c14-efficiency', 2), '電池の電流', 0.001, 0.003), 8.204e-5, 0.03);
    const big = figOf('c14-efficiency', 6);
    near(maxOf(big, '電池の電流'), 0.3811, 0.02);
    near(meanOf(big, '電池の電流'), 0.1199, 0.02);
  });
  it('15-7: 音量つまみ(736)', () => {
    const m = maxima(tweakOf('c14-volume', 3));
    [0.2098, 0.6297, 2.099].forEach((v, i) => near(m[i]!, v, 0.02));
  });
  it('15-8: 差動増幅と同相除去(737)', () => {
    const d = figOf('c14-diff', 1);
    near(maxOf(d, '混ざった波'), 0.5438, 0.01);
    near(maxOf(d, 'ハム'), 0.5, 0.01);
    const m = maxima(tweakOf('c14-diff', 6));
    [0.9995, 1.047, 1.403].forEach((v, i) => near(m[i]!, v, 0.02));
  });
});
