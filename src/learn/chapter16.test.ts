// 第 16 章「数学 3: フーリエとラプラス」(T332): データと図の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, getLesson, lessonNo } from './chapters';
import { polesLabel } from './poles';
import { responseData } from './response';
import { spectrumFigureData } from './spectrum';
import { getLessonStage } from './stages';
import type { LessonCard, LessonFigure } from './types';
import { sampleAt, tweakWaveData, waveFigureData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c16-fourier', 'c16-spectrum', 'c16-laplace', 'c16-sdomain', 'c16-tf', 'c16-poles', 'c16-step', 'c16-q'];
/** 第 16〜18 章の単元の面 */
const STAGES = [750, 751, 752, 760, 761, 762, 763, 764, 765, 770, 771, 772, 773, 774, 775, 776, 777];

/** 単元 lessonId の n 枚目(1 から数える)のカード本体の図 */
function figure<K extends LessonFigure['kind']>(lessonId: string, n: number, kind: K): Extract<LessonFigure, { kind: K }> {
  const card = getLesson(lessonId).cards[n - 1]!;
  const fig = 'figure' in card ? card.figure : undefined;
  if (fig?.kind !== kind) throw new Error(`${lessonId} の ${n} 枚目に ${kind} の図がありません`);
  return fig as Extract<LessonFigure, { kind: K }>;
}
/** 波形の図の線 label の時刻 t の値 */
function waveAt(lessonId: string, n: number, label: string, t: number): number {
  const fig = figure(lessonId, n, 'wave');
  const d = waveFigureData(getLessonStage(fig.stage), fig);
  const line = d.lines.find((l) => l.label === label);
  if (!line) throw new Error(`no line ${label}`);
  return sampleAt(d.times, line.values, t);
}
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};

describe('第 16 章のデータ', () => {
  it('応用編の章で、どのワールドの「学ぶ」でもない', () => {
    const c16 = allChapters()[15]!;
    expect(c16.applied).toBe(true);
    expect(c16.worlds).toEqual([]);
  });
  it('単元とカードの数・前提の単元', () => {
    expect(allChapters()[15]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([8, 7, 8, 8, 7, 7, 7, 8]);
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual(LESSONS.map(() => []));
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c13-trig'],
      ['c16-fourier'],
      ['c13-euler', 'c11-exp'],
      ['c16-laplace', 'c11-ode'],
      ['c16-sdomain', 'c13-lpf'],
      ['c16-tf'],
      ['c16-poles'],
      ['c16-step', 'c11-osc'],
    ]);
    expect(lessonNo('c16-q')).toBe('16-8');
  });
  it('図の種類: 極・零点の図・応答の図・スペクトルの図', () => {
    const n: Record<string, number> = {};
    for (const l of allChapters()[15]!.lessons) {
      for (const card of l.cards) {
        if ('figure' in card && card.figure) n[card.figure.kind] = (n[card.figure.kind] ?? 0) + 1;
      }
    }
    expect(n['poles']).toBe(8);
    expect(n['response']).toBe(5);
    expect(n['spectrum']).toBe(3);
  });
});

describe('第 16〜18 章の単元の面', () => {
  it('750〜777 の 17 面の想定解が issues・焼け・熱いなしで解ける', () => {
    for (const id of STAGES) {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.sim, `${id}`).toBeTruthy();
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
    }
  }, 60000);
});

describe('第 16 章の図の数値', () => {
  it('16-2: 方形波と三角波の倍音(750)', () => {
    const cases: [number, number[], number][] = [
      [1, [6.366, 2.122, 1.274, 0.9099, 0.7079], 0.02],
      [2, [4.053, 0.4504, 0.1622, 0.0828, 0.0501], 0.03],
    ];
    for (const [card, odd, rel] of cases) {
      const fig = figure('c16-spectrum', card, 'spectrum');
      const { amps } = spectrumFigureData(getLessonStage(fig.stage), fig);
      odd.forEach((v, i) => near(amps[2 * i]!, v, rel));
      if (card === 1) [1, 3, 5, 7].forEach((i) => expect(amps[i]!).toBeLessThan(0.01));
    }
  });
  it('16-4: RC のステップ(751)', () => {
    near(waveAt('c16-sdomain', 6, 'ローパス', 0.001), 0.6339, 0.02);
    near(waveAt('c16-sdomain', 7, 'ローパス', 0.002), 0.8646, 0.02);
  });
  it('16-7: 応答の図の測った点が線に乗る', () => {
    for (const card of [1, 3]) {
      const fig = figure('c16-step', card, 'response');
      const d = responseData(fig);
      expect(fig.points!.length).toBeGreaterThan(0);
      for (const p of fig.points!) {
        const y = sampleAt(d.ts, d.curves[0]!, p.t);
        expect(Math.abs(p.y - y), `${card} 枚目 t=${p.t}: 丸 ${p.y}・線 ${y}`).toBeLessThanOrEqual(0.01);
      }
    }
  });
  it('16-8: R を変えると行き過ぎが変わる(752)', () => {
    const card = getLesson('c16-q').cards[4] as TweakCard;
    expect(card.kind).toBe('tweak');
    const d = tweakWaveData(getLessonStage(card.stage), card);
    [1.716, 1.16, 1.0].forEach((v, i) => near(Math.max(...Array.from(d.lines[i]!.values)), v, 0.02));
  });
  it('16-8: 極の読み上げ', () => {
    const label = polesLabel(figure('c16-q', 4, 'poles'));
    for (const s of ['−100 ± j995', '−500 ± j866', '−1k(2 つ重なり)']) expect(label).toContain(s);
  });
});
