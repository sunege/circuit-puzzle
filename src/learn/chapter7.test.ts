// 第 7 章(T165): データ・単元の面・波形。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId } from './chapters';
import { worldLearnTarget } from './progress';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakBoard, tweakReadings } from './tweak';
import { WAVE_POINTS, tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

function waveCard(lessonId: string, title: string): WaveFigure {
  const l = getLesson(lessonId);
  for (const c of l.cards) {
    if (c.title !== title) continue;
    if ((c.kind === 'text' || c.kind === 'choice' || c.kind === 'number') && c.figure?.kind === 'wave') return c.figure;
    if (c.kind === 'choice' && c.answerFigure?.kind === 'wave') return c.answerFigure;
  }
  throw new Error(`no wave ${title}`);
}
function tweakCard(lessonId: string, stage: number): TweakCard {
  const c = getLesson(lessonId).cards.find((x): x is TweakCard => x.kind === 'tweak' && x.stage === stage);
  if (!c) throw new Error('no tweak');
  return c;
}
function at(d: WaveData, line: number, t: number): number {
  return d.lines[line]!.values[Math.round((t / d.durationS) * (WAVE_POINTS - 1))]!;
}
const dataOf = (f: WaveFigure): WaveData => waveFigureData(getLessonStage(f.stage), f);
const range = (d: WaveData, line: number, from: number, to: number): Float64Array => {
  const v = d.lines[line]!.values;
  const a = Math.round((from / d.durationS) * (WAVE_POINTS - 1));
  const b = Math.round((to / d.durationS) * (WAVE_POINTS - 1));
  return v.slice(a, b + 1);
};
const maxOf = (v: ArrayLike<number>): number => Math.max(...Array.from(v));
const minOf = (v: ArrayLike<number>): number => Math.min(...Array.from(v));
// 0.2 秒などの範囲で、+8 V より上と −8 V より下の 2 つの状態が入れ替わる回数
const switches = (v: ArrayLike<number>): number => {
  let n = 0;
  let last: 'hi' | 'lo' | null = null;
  for (const x of Array.from(v)) {
    const s = x > 8 ? 'hi' : x < -8 ? 'lo' : null;
    if (s === null) continue;
    if (last !== null && s !== last) n++;
    last = s;
  }
  return n;
};

const ids = (n: number) => lessonsForStage(n).map((l) => l.id);

describe('第 7 章のデータ', () => {
  it('単元とカードの数', () => {
    const c7 = allChapters()[6]!;
    expect(c7.lessons.map((l) => l.id)).toEqual(['c7-rule', 'c7-noninv', 'c7-inv', 'c7-integ', 'c7-schmitt', 'c7-osc']);
    expect(c7.lessons.map((l) => l.cards.length)).toEqual([8, 8, 8, 8, 8, 8]);
    expect(lessonNo('c7-integ')).toBe('7-4');
    expect(nextLessonId('c7-osc')).toBe('c8-ohm');
  });
  it('面との対応', () => {
    expect(ids(26)).toEqual(['c7-noninv']);
    expect(ids(27)).toEqual(['c7-inv']);
    expect(ids(28)).toEqual(['c7-integ']);
    expect(ids(29)).toEqual(['c7-schmitt']);
    expect(ids(37)).toEqual(['c7-osc']);
    expect(ids(30)).toEqual(['c7-osc']);
    expect(chaptersForWorld(5).map((c) => c.id)).toEqual([7]);
    expect(worldLearnTarget(chaptersForWorld(5), createInitialSave()).id).toBe(7);
  });
});

describe('第 7 章の単元の面', () => {
  const run = (id: number, edit: (b: BoardState) => BoardState) => {
    const stage = getLessonStage(id);
    return evaluateBoard(stage, withFixedParts(stage.fixedParts, edit(stage.reference), stage.fixedWires));
  };
  const wrong = (id: number, edit: (b: BoardState) => BoardState) => {
    const ev = run(id, edit);
    expect(ev.issues, `${id}`).toEqual([]);
    expect(ev.judge?.passed, `${id}`).toBe(false);
    return ev;
  };
  const setType = (type: string, v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => (p.type === type ? { ...p, value: v } : p)) });
  const dropType = (type: string) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.filter((p) => p.type !== type) });
  it('想定解が合格する', () => {
    for (let id = 860; id <= 869; id++) {
      const ev = run(id, (b) => b);
      expect(ev.judge?.passed, `${id}`).toBe(true);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
    }
  });
  it('間違いの盤は通らない', () => {
    wrong(860, dropType('opamp'));
    for (const v of [1000, 4700, 10000]) wrong(862, setType('resistor', v));
    wrong(862, dropType('resistor'));
    for (const v of [10000, 47000]) wrong(863, setType('resistor', v));
    wrong(863, dropType('resistor'));
    for (const v of [20000, 47000]) wrong(864, setType('resistor', v));
    wrong(864, dropType('resistor'));
    for (const v of [0.0000047, 0.000022]) wrong(865, setType('capacitor', v));
    wrong(865, dropType('capacitor'));
    for (const v of [22000, 100000]) wrong(867, setType('resistor', v));
    wrong(867, dropType('resistor'));
    for (const v of [4700, 22000]) wrong(868, setType('resistor', v));
    wrong(868, dropType('resistor'));
  });
});

describe('waveFigureData(第 7 章)', () => {
  it('7-1 比べて振り切る', () => {
    const d = dataOf(waveCard('c7-rule', '比べて振り切る'));
    expect(at(d, 0, 0.25)).toBeCloseTo(4, 2);
    expect(at(d, 1, 0.5)).toBeCloseTo(1.5, 2);
    expect(at(d, 2, 0.05)).toBeCloseTo(-9, 2);
    expect(at(d, 2, 0.1)).toBeCloseTo(9, 2);
    expect(at(d, 2, 0.5)).toBeCloseTo(-9, 2);
    expect(at(d, 2, 1.25)).toBeCloseTo(9, 2);
  });
  it('7-1 ぴったりついていく', () => {
    const d = dataOf(waveCard('c7-rule', 'ぴったりついていく'));
    expect(at(d, 1, 0.1)).toBeCloseTo(1.902, 2);
    const a = d.lines[0]!.values;
    const b = d.lines[1]!.values;
    for (let i = 0; i < WAVE_POINTS; i++) expect(Math.abs(a[i]! - b[i]!)).toBeLessThan(0.01);
  });
  it('7-2 倍率の式', () => {
    const d = dataOf(waveCard('c7-noninv', '倍率の式'));
    expect(at(d, 0, 0.05)).toBeCloseTo(1, 2);
    expect(at(d, 1, 0.05)).toBeCloseTo(3, 2);
    expect(at(d, 1, 0.15)).toBeCloseTo(-3, 2);
  });
  it('7-2 10 kΩ では?', () => {
    const d = dataOf(waveCard('c7-noninv', '10 kΩ では?'));
    expect(maxOf(d.lines[1]!.values)).toBeCloseTo(9, 2);
    expect(minOf(d.lines[1]!.values)).toBeCloseTo(-9, 2);
    expect(at(d, 1, 0.025)).toBeCloseTo(8.25, 2);
  });
  it('7-3 上下が逆に 2 倍', () => {
    const d = dataOf(waveCard('c7-inv', '上下が逆に 2 倍'));
    expect(at(d, 1, 0.05)).toBeCloseTo(-2, 2);
    expect(at(d, 1, 0.15)).toBeCloseTo(2, 2);
  });
  it('7-3 足し算の波', () => {
    const d = dataOf(waveCard('c7-inv', '足し算の波'));
    expect(at(d, 2, 0.05)).toBeCloseTo(-1.675, 2);
    expect(at(d, 2, 0.3)).toBeCloseTo(1.675, 2);
    expect(at(d, 2, 0.25)).toBeCloseTo(-0.5, 2);
    expect(maxOf(d.lines[2]!.values)).toBeCloseTo(2.5, 2);
  });
  it('7-4 まっすぐ上げ下げ', () => {
    const d = dataOf(waveCard('c7-integ', 'まっすぐ上げ下げ'));
    expect(at(d, 1, 0.1)).toBeCloseTo(-1.01, 2);
    expect(at(d, 1, 0.2)).toBeCloseTo(-2.01, 2);
    expect(at(d, 1, 0.25)).toBeCloseTo(-2.46, 2);
    expect(at(d, 1, 0.5)).toBeCloseTo(-0.01, 2);
    expect(at(d, 1, 0.75)).toBeCloseTo(-2.46, 2);
    expect(minOf(d.lines[1]!.values)).toBeCloseTo(-2.48, 2);
    expect(maxOf(d.lines[1]!.values)).toBeLessThan(0);
  });
  it('7-4 オペアンプなしだと?', () => {
    const d = dataOf(waveCard('c7-integ', 'オペアンプなしだと?'));
    expect(at(d, 1, 0.1)).toBeCloseTo(0.634, 2);
    expect(at(d, 1, 0.2)).toBeCloseTo(0.865, 2);
    expect(maxOf(d.lines[1]!.values)).toBeLessThan(0.95);
  });
  it('7-5 揺れる波を比べると', () => {
    const d = dataOf(waveCard('c7-schmitt', '揺れる波を比べると'));
    expect(d.durationS).toBeCloseTo(0.3, 3);
    const v = range(d, 1, 0.2, 0.3);
    expect(switches(v)).toBeGreaterThanOrEqual(3);
  });
  it('7-5 切り替わる高さ', () => {
    const d = dataOf(waveCard('c7-schmitt', '切り替わる高さ'));
    expect(at(d, 1, 0.28)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.3)).toBeCloseTo(-9, 2);
    expect(at(d, 1, 0.5)).toBeCloseTo(-9, 2);
    expect(at(d, 1, 0.6)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.75)).toBeCloseTo(9, 2);
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(3.47, 2);
    expect(switches(range(d, 1, 0, 1))).toBe(3);
  });
  it('7-5 22 kΩ では?', () => {
    const d = dataOf(waveCard('c7-schmitt', '22 kΩ では?'));
    expect(minOf(d.lines[1]!.values)).toBeGreaterThan(8.99);
  });
  it('7-6 追いかけっこ', () => {
    const d = dataOf(waveCard('c7-osc', '追いかけっこ'));
    expect(d.durationS).toBeCloseTo(1.5, 3);
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(9, 2);
    expect(minOf(d.lines[0]!.values)).toBeCloseTo(-9, 2);
    expect(maxOf(d.lines[1]!.values)).toBeCloseTo(4.46, 2);
    expect(minOf(d.lines[1]!.values)).toBeCloseTo(-4.46, 2);
    expect(at(d, 0, 0.2)).toBeCloseTo(9, 2);
    expect(at(d, 0, 0.4)).toBeCloseTo(-9, 2);
    expect(at(d, 0, 0.6)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.1)).toBeCloseTo(4.13, 2);
    expect(at(d, 1, 0.3)).toBeCloseTo(-3.31, 2);
  });
  it('7-6 輪を切ると?', () => {
    const d = dataOf(waveCard('c7-osc', '輪を切ると?'));
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(-9, 2);
    expect(minOf(d.lines[0]!.values)).toBeCloseTo(-9, 2);
    expect(Math.max(Math.abs(maxOf(d.lines[1]!.values)), Math.abs(minOf(d.lines[1]!.values)))).toBeLessThan(0.001);
  });
});

describe('tweakWaveData(第 7 章)', () => {
  it('7-1 基準を変えよう', () => {
    const d = tweakWaveData(getLessonStage(860), tweakCard('c7-rule', 860));
    expect(d.lines.map((l) => l.label)).toEqual(['1.5 V', '3 V', '5 V']);
    expect(at(d, 0, 0.1)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.1)).toBeCloseTo(-9, 2);
    expect(at(d, 2, 0.1)).toBeCloseTo(-9, 2);
    expect(at(d, 0, 0.2)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.2)).toBeCloseTo(9, 2);
    expect(at(d, 2, 0.2)).toBeCloseTo(-9, 2);
    expect(maxOf(d.lines[2]!.values)).toBeCloseTo(-9, 2);
  });
  it('7-2 Rf を変えよう', () => {
    const d = tweakWaveData(getLessonStage(862), tweakCard('c7-noninv', 862));
    expect(d.lines.map((l) => l.label)).toEqual(['1 kΩ', '2 kΩ', '4.7 kΩ', '10 kΩ']);
    [2, 3, 5.7, 9].forEach((x, i) => expect(at(d, i, 0.05)).toBeCloseTo(x, 2));
    [1.5, 2.25, 4.275, 8.25].forEach((x, i) => expect(at(d, i, 0.025)).toBeCloseTo(x, 2));
  });
  it('7-3 Rf を変えよう', () => {
    const d = tweakWaveData(getLessonStage(863), tweakCard('c7-inv', 863));
    expect(d.lines.map((l) => l.label)).toEqual(['10 kΩ', '20 kΩ', '47 kΩ']);
    [-1, -2, -4.7].forEach((x, i) => expect(at(d, i, 0.05)).toBeCloseTo(x, 2));
  });
  it('7-4 コンデンサを変えよう', () => {
    const d = tweakWaveData(getLessonStage(865), tweakCard('c7-integ', 865));
    expect(d.lines.map((l) => l.label)).toEqual(['4.7 µF', '10 µF', '22 µF']);
    [-5.234, -2.46, -1.118].forEach((x, i) => expect(at(d, i, 0.25)).toBeCloseTo(x, 2));
    [-5.276, -2.48, -1.127].forEach((x, i) => expect(minOf(d.lines[i]!.values)).toBeCloseTo(x, 2));
  });
  it('7-5 戻す抵抗を変えよう', () => {
    const d = tweakWaveData(getLessonStage(867), tweakCard('c7-schmitt', 867));
    expect(d.lines.map((l) => l.label)).toEqual(['22 kΩ', '47 kΩ', '100 kΩ']);
    expect(minOf(d.lines[0]!.values)).toBeGreaterThan(8.99);
    expect(at(d, 1, 0.28)).toBeCloseTo(9, 2);
    expect(at(d, 1, 0.3)).toBeCloseTo(-9, 2);
    expect(at(d, 2, 0.25)).toBeCloseTo(9, 2);
    expect(at(d, 2, 0.28)).toBeCloseTo(-9, 2);
    expect(at(d, 2, 0.55)).toBeCloseTo(9, 2);
  });
  it('7-6 コンデンサを変えよう', () => {
    const d = tweakWaveData(getLessonStage(868), tweakCard('c7-osc', 868));
    expect(d.lines.map((l) => l.label)).toEqual(['10 µF', '22 µF', '47 µF']);
    expect(at(d, 0, 0.05)).toBeCloseTo(4.409, 2);
    expect(at(d, 0, 0.15)).toBeCloseTo(-4.409, 2);
    expect(at(d, 1, 0.1)).toBeCloseTo(4.131, 2);
    expect(at(d, 2, 0.25)).toBeCloseTo(4.193, 2);
  });
});

describe('tweakReadings(第 7 章)', () => {
  it('7-1 の選択肢はどれも焼けない', () => {
    const stage = getLessonStage(860);
    const card = tweakCard('c7-rule', 860);
    const heats = card.options.map((_, i) => tweakReadings(stage, card, tweakBoard(stage, card, i)).heat);
    expect(heats.every((h) => h === 'ok')).toBe(true);
  });
});
