// 第 17 章「数学 3: フーリエとラプラス」(T332): データと図の数値。数値は計画で測った実測。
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

describe('第 17 章のデータ', () => {
  it('応用編の章で、どのワールドの「学ぶ」でもない', () => {
    const c16 = allChapters()[16]!;
    expect(c16.applied).toBe(true);
    expect(c16.worlds).toEqual([]);
  });
  it('単元とカードの数・前提の単元', () => {
    expect(allChapters()[16]!.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(LESSONS.map((id) => getLesson(id).cards.length)).toEqual([8, 7, 8, 8, 13, 10, 8, 9]);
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
    expect(lessonNo('c16-q')).toBe('17-8');
  });
  it('図の種類: 極・零点の図・応答の図・スペクトルの図', () => {
    const n: Record<string, number> = {};
    for (const l of allChapters()[16]!.lessons) {
      for (const card of l.cards) {
        if ('figure' in card && card.figure) n[card.figure.kind] = (n[card.figure.kind] ?? 0) + 1;
      }
    }
    expect(n['poles']).toBe(9);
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

describe('第 17 章の図の数値', () => {
  it('17-2: 方形波と三角波の倍音(750)', () => {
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
  it('17-4: RC のステップ(751)', () => {
    near(waveAt('c16-sdomain', 6, 'ローパス', 0.001), 0.6339, 0.02);
    near(waveAt('c16-sdomain', 7, 'ローパス', 0.002), 0.8646, 0.02);
  });
  it('17-7: 応答の図の測った点が線に乗る', () => {
    for (const card of [1, 4]) {
      const fig = figure('c16-step', card, 'response');
      const d = responseData(fig);
      expect(fig.points!.length).toBeGreaterThan(0);
      for (const p of fig.points!) {
        const y = sampleAt(d.ts, d.curves[0]!, p.t);
        expect(Math.abs(p.y - y), `${card} 枚目 t=${p.t}: 丸 ${p.y}・線 ${y}`).toBeLessThanOrEqual(0.01);
      }
    }
  });
  it('17-7: sin を入れた直後の式(H 倍の sin + 回路自身の波)が 722 の計算と合う', () => {
    const stage = getLessonStage(722);
    const d = waveFigureData(stage, { kind: 'wave', stage: 722, show: 'reference', probes: ['OUT'] });
    const out = d.lines[0]!.values;
    const w = 2 * Math.PI;
    const tau = 0.1;
    const gain = 1 / Math.hypot(1, w * tau);
    near(5 * gain, 4.234, 0.001);
    near(Math.atan(w * tau), 0.561, 0.001);
    near((5 * w * tau) / (1 + (w * tau) ** 2), 2.252, 0.001);
    for (const t of [0.05, 0.1, 0.2, 0.3, 0.5, 1, 1.5]) {
      const y = 4.234 * Math.sin(w * t - 0.561) + 2.252 * Math.exp(-10 * t);
      expect(Math.abs(sampleAt(d.times, out, t) - y), `t=${t}`).toBeLessThanOrEqual(0.08);
    }
  });
  it('17-6・17-8: 極からの距離で読んだ倍率が H(jω) と合う', () => {
    for (const [w, gain] of [[0, 1], [1000, 0.707], [2000, 0.447], [3000, 0.316]] as const) {
      near(1000 / Math.hypot(1000, w), gain, 0.002);
    }
    const im = Math.sqrt(1e6 - 100 ** 2);
    const d1 = Math.hypot(100, 1000 - im);
    const d2 = Math.hypot(100, 1000 + im);
    near(d1, 100, 0.002);
    near(d2, 1997, 0.002);
    near(1e6 / (d1 * d2), 5, 0.001);
  });
  it('17-8: R を変えると行き過ぎが変わる(752)', () => {
    const card = getLesson('c16-q').cards[4] as TweakCard;
    expect(card.kind).toBe('tweak');
    const d = tweakWaveData(getLessonStage(card.stage), card);
    [1.716, 1.16, 1.0].forEach((v, i) => near(Math.max(...Array.from(d.lines[i]!.values)), v, 0.02));
  });
  it('17-8: 極の読み上げ', () => {
    const label = polesLabel(figure('c16-q', 4, 'poles'));
    for (const s of ['−100 ± j995', '−500 ± j866', '−1k(2 つ重なり)']) expect(label).toContain(s);
  });
});
