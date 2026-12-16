// 第 14 章「数学 2」(T325): データ・単元の面(720〜722・730〜737・740〜747)・波形の数値。数値は計画で測った実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, getLesson, lessonNo } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, LessonFigure, WaveFigure } from './types';
import { tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

const LESSONS = ['c13-sin', 'c13-phase', 'c13-trig', 'c13-complex', 'c13-euler', 'c13-imp', 'c13-lpf', 'c13-db'];
const STAGES = [720, 721, 722, 730, 731, 732, 733, 734, 735, 736, 737, 740, 741, 742, 743, 744, 745, 746, 747];

const dataOf = (stage: number, probes: string[], extra: Partial<WaveFigure> = {}): WaveData =>
  waveFigureData(getLessonStage(stage), { kind: 'wave', stage, show: 'reference', probes, ...extra });
function tweakOf(id: string): WaveData {
  const card = getLesson(id).cards.find((c): c is TweakCard => c.kind === 'tweak')!;
  return tweakWaveData(getLessonStage(card.stage), card);
}
const lineOf = (d: WaveData, label: string): Float64Array => {
  const l = d.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l.values;
};
const valueAt = (d: WaveData, label: string, t: number): number => {
  const i = Math.round(((t - d.startS) / (d.durationS - d.startS)) * (d.times.length - 1));
  return lineOf(d, label)[i]!;
};
const maxOf = (d: WaveData, label: string): number => Math.max(...Array.from(lineOf(d, label)));
const minOf = (d: WaveData, label: string): number => Math.min(...Array.from(lineOf(d, label)));
/** 相対誤差 rel の内側 */
const near = (actual: number, expected: number, rel: number): void => {
  expect(Math.abs(actual - expected), `${actual} ≒ ${expected}`).toBeLessThanOrEqual(Math.abs(expected) * rel);
};

/** 第 14 章のカードの図(`figure`)の種類ごとの枚数。pair は中の 2 つも数える(ゲート 71) */
function countFigures(): Record<string, number> {
  const n: Record<string, number> = {};
  const add = (f: LessonFigure): void => {
    n[f.kind] = (n[f.kind] ?? 0) + 1;
    if (f.kind === 'pair') f.figures.forEach(add);
  };
  for (const l of allChapters()[13]!.lessons) for (const c of l.cards) if ('figure' in c && c.figure) add(c.figure);
  return n;
}

describe('第 14 章のデータ', () => {
  it('応用編の章で、単元とカードの数', () => {
    const c13 = allChapters()[13]!;
    expect(c13.applied).toBe(true);
    expect(c13.worlds).toEqual([]);
    expect(c13.lessons.map((l) => l.id)).toEqual(LESSONS);
    expect(c13.lessons.map((l) => l.cards.length)).toEqual([8, 8, 8, 10, 8, 9, 9, 8]);
    expect(lessonNo('c13-db')).toBe('14-8');
  });
  it('単元の stages は空で、前提の単元が決まっている', () => {
    expect(LESSONS.map((id) => getLesson(id).stages)).toEqual(LESSONS.map(() => []));
    expect(LESSONS.map((id) => getLesson(id).prereq)).toEqual([
      ['c11-rules'],
      ['c13-sin', 'c11-integ'],
      ['c13-sin'],
      ['c13-trig'],
      ['c13-complex', 'c11-exp'],
      ['c13-euler', 'c13-phase'],
      ['c13-imp'],
      ['c13-lpf'],
    ]);
  });
  it('図の種類: フェーザ図・関数のグラフ・周波数特性の図', () => {
    const n = countFigures();
    expect(n['phasor']).toBe(22);
    expect(n['bode']).toBe(6);
    expect(n['pair']).toBe(4);
    expect(n['blocks']).toBe(2);
    expect(n['plot']).toBeGreaterThanOrEqual(1);
  });
});

describe('第 13〜15 章の単元の面', () => {
  it('720〜747 の 19 面の想定解が issues・焼け・熱いなしで解ける', () => {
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

describe('第 14 章の図の数値', () => {
  it('720: コイルの電流は 0 から始まり 0〜159 mA', () => {
    const d = dataOf(720, ['電流']);
    near(maxOf(d, '電流'), 0.1588, 0.02);
    expect(minOf(d, '電流')).toBeGreaterThan(-0.003);
    near(valueAt(d, '電流', 0.25), 0.0798, 0.03);
  });
  it('721: RC 直列の C の電圧と電流', () => {
    const d = dataOf(721, ['入力', 'C の電圧', '電流'], { fromS: 1 });
    near(maxOf(d, 'C の電圧'), 4.228, 0.02);
    near(maxOf(d, '電流'), 2.656e-3, 0.02);
    near(valueAt(d, '入力', 1.25), 4.999, 0.02);
    near(valueAt(d, 'C の電圧', 1.25), 3.581, 0.02);
  });
  it('722: ローパスの周波数ごとの OUT の山', () => {
    const d = tweakOf('c13-lpf');
    near(maxOf(d, '0.5 Hz'), 4.768, 0.02);
    near(maxOf(d, '1.59 Hz'), 3.527, 0.02);
    near(maxOf(d, '5 Hz'), 1.504, 0.02);
  });
});
