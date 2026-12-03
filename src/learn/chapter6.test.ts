// 第 6 章(T163): データ・単元の面・波形。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId } from './chapters';
import { worldLearnTarget } from './progress';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { tweakBoard, tweakReadings } from './tweak';
import { WAVE_POINTS, tweakWaveData, waveFigureData, waveYRange } from './wave';
import type { WaveData } from './wave';
import { createInitialSave } from '../game/progress';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

function waveCard(lessonId: string, title: string): WaveFigure {
  const l = getLesson(lessonId);
  for (const c of l.cards) {
    if (c.title !== title) continue;
    if ((c.kind === 'text' || c.kind === 'choice' || c.kind === 'number') && c.figure?.kind === 'wave') return c.figure;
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
const end = (d: WaveData, line: number): number => d.lines[line]!.values[WAVE_POINTS - 1]!;
const dataOf = (f: WaveFigure): WaveData => waveFigureData(getLessonStage(f.stage), f);
const range = (d: WaveData, line: number, from: number, to: number): Float64Array => {
  const v = d.lines[line]!.values;
  const a = Math.round((from / d.durationS) * (WAVE_POINTS - 1));
  const b = Math.round((to / d.durationS) * (WAVE_POINTS - 1));
  return v.slice(a, b + 1);
};
const maxOf = (v: ArrayLike<number>): number => Math.max(...Array.from(v));
const minOf = (v: ArrayLike<number>): number => Math.min(...Array.from(v));
const ripple = (d: WaveData, line: number): number => {
  const r = range(d, line, 1, 2);
  return maxOf(r) - minOf(r);
};

const ids = (n: number) => lessonsForStage(n).map((l) => l.id);

describe('第 6 章のデータ', () => {
  it('単元とカードの数', () => {
    const c6 = allChapters()[5]!;
    expect(c6.lessons.map((l) => l.id)).toEqual(['c6-led', 'c6-zener', 'c6-switch', 'c6-amp', 'c6-astable']);
    expect(c6.lessons.map((l) => l.cards.length)).toEqual([9, 9, 9, 8, 8]);
    expect(lessonNo('c6-amp')).toBe('6-4');
    expect(nextLessonId('c6-astable')).toBe('c7-rule');
  });
  it('面との対応', () => {
    expect(ids(21)).toEqual(['c1-power', 'c6-led']);
    expect(ids(22)).toEqual(['c6-zener']);
    expect(ids(23)).toEqual(['c6-switch']);
    expect(ids(35)).toEqual(['c6-amp']);
    expect(ids(24)).toEqual(['c6-amp']);
    expect(ids(36)).toEqual(['c6-astable']);
    expect(ids(25)).toEqual(['c6-astable']);
    expect(chaptersForWorld(4).map((c) => c.id)).toEqual([6]);
    expect(worldLearnTarget(chaptersForWorld(4), createInitialSave()).id).toBe(6);
  });
});

describe('第 6 章の単元の面', () => {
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
  const val = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: v })) });
  const none = (b: BoardState): BoardState => ({ ...b, parts: [] });
  it('想定解が合格する', () => {
    for (let id = 850; id <= 857; id++) {
      const ev = run(id, (b) => b);
      expect(ev.judge?.passed, `${id}`).toBe(true);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
    }
  });
  it('間違いの盤は通らない', () => {
    for (const v of [330, 1500, 100]) wrong(850, val(v));
    wrong(850, none);
    for (const v of [3.3, 6.2]) wrong(852, val(v));
    wrong(852, none);
    wrong(852, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, x: 11, y: 8, rot: 90 })) }));
    wrong(854, none);
    for (const v of [1000, 2200]) wrong(855, val(v));
    wrong(855, none);
    const p7 = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => (p.id === 'p7' ? { ...p, value: v } : p)) });
    for (const v of [0.0000047, 0.000022]) wrong(856, p7(v));
    wrong(856, none);
    wrong(856, (b) => ({ ...b, parts: b.parts.filter((p) => p.id !== 'p8') }));
  });
  it('850 の 100 Ω は LED が焼ける', () => {
    const ev = wrong(850, val(100));
    const d1 = ev.burned.find((b) => b.partId === 'd1');
    expect(d1?.what).toBe('current');
    expect(d1?.value).toBeCloseTo(0.0636, 3);
  });
});

describe('waveFigureData(第 6 章)', () => {
  it('6-2', () => {
    const a = dataOf(waveCard('c6-zener', '揺れが消えた'));
    expect(at(a, 0, 0.025)).toBeCloseTo(9.99, 2);
    expect(at(a, 0, 0.075)).toBeCloseTo(8.01, 2);
    expect(minOf(a.lines[1]!.values)).toBeCloseTo(5.112, 2);
    expect(maxOf(a.lines[1]!.values)).toBeCloseTo(5.121, 2);
    expect(maxOf(a.lines[1]!.values) - minOf(a.lines[1]!.values)).toBeLessThan(0.02);
    expect(at(a, 1, 0.5)).toBeCloseTo(5.12, 2);
    const b = dataOf(waveCard('c6-zener', '順向きにすると?'));
    expect(minOf(b.lines[0]!.values)).toBeCloseTo(0.85, 2);
    expect(maxOf(b.lines[0]!.values)).toBeCloseTo(0.89, 2);
  });
  it('6-3', () => {
    const a = dataOf(waveCard('c6-switch', '入力で OUT が変わる'));
    expect(at(a, 0, 0.25)).toBeCloseTo(5, 2);
    expect(at(a, 1, 0.25)).toBeCloseTo(0.209, 2);
    expect(at(a, 0, 0.75)).toBeCloseTo(0, 2);
    expect(at(a, 1, 0.75)).toBeCloseTo(9.0, 2);
    expect(at(a, 1, 1.25)).toBeCloseTo(0.209, 2);
    const b = dataOf(waveCard('c6-switch', '電流で見ると'));
    expect(at(b, 0, 0.25)).toBeCloseTo(0.0004, 4);
    expect(at(b, 1, 0.25)).toBeCloseTo(0.0088, 4);
    expect(at(b, 0, 0.75)).toBeLessThan(0.00001);
    expect(at(b, 1, 0.75)).toBeLessThan(0.00001);
    const c = dataOf(waveCard('c6-switch', '100 kΩ では?'));
    expect(at(c, 1, 0.25)).toBeCloseTo(0.0043, 4);
  });
  it('6-4', () => {
    const a = dataOf(waveCard('c6-amp', 'エミッタはついていく'));
    expect(minOf(a.lines[0]!.values)).toBeCloseTo(1.35, 2);
    expect(maxOf(a.lines[0]!.values)).toBeCloseTo(1.75, 2);
    expect(minOf(a.lines[1]!.values)).toBeCloseTo(0.65, 2);
    expect(maxOf(a.lines[1]!.values)).toBeCloseTo(1.05, 2);
    const b = dataOf(waveCard('c6-amp', '上下が逆になる'));
    expect(at(b, 1, 0.025)).toBeCloseTo(4.11, 2);
    expect(at(b, 1, 0.075)).toBeCloseTo(5.98, 2);
    const c = dataOf(waveCard('c6-amp', '揺れだけを取り出す'));
    expect(minOf(range(c, 0, 0.5, 1))).toBeCloseTo(4.36, 2);
    expect(maxOf(range(c, 0, 0.5, 1))).toBeCloseTo(5.68, 2);
    expect(minOf(range(c, 1, 0.5, 1))).toBeCloseTo(-0.62, 2);
    expect(maxOf(range(c, 1, 0.5, 1))).toBeCloseTo(0.7, 2);
  });
  it('6-5', () => {
    const a = dataOf(waveCard('c6-astable', 'ベースが戻るまで'));
    expect(at(a, 0, 1)).toBeCloseTo(0.209, 2);
    expect(at(a, 0, 1.2)).toBeCloseTo(9.0, 2);
    expect(at(a, 0, 1.5)).toBeCloseTo(0.209, 2);
    expect(at(a, 0, 2)).toBeCloseTo(9.0, 2);
    expect(minOf(a.lines[1]!.values)).toBeCloseTo(-7.98, 1);
    expect(maxOf(range(a, 1, 1, 3))).toBeCloseTo(0.75, 2);
    const b = dataOf(waveCard('c6-astable', '1 個だけだと?'));
    expect(maxOf(range(b, 0, 0.5, 3))).toBeCloseTo(0.21, 2);
  });
});

describe('tweakWaveData(第 6 章)', () => {
  it('6-2 ツェナー', () => {
    const d = tweakWaveData(getLessonStage(852), tweakCard('c6-zener', 852));
    expect(d.lines.map((l) => l.label)).toEqual(['3.3 V', '5.1 V', '6.2 V']);
    expect(at(d, 0, 0.5)).toBeCloseTo(3.32, 2);
    expect(at(d, 1, 0.5)).toBeCloseTo(5.12, 2);
    expect(at(d, 2, 0.5)).toBeCloseTo(6.21, 2);
  });
  it('6-3 ベースの抵抗', () => {
    const d = tweakWaveData(getLessonStage(854), tweakCard('c6-switch', 854));
    expect(d.lines.map((l) => l.label)).toEqual(['10 kΩ', '100 kΩ', '1 MΩ']);
    expect(at(d, 0, 0.25)).toBeCloseTo(0.209, 2);
    expect(at(d, 1, 0.25)).toBeCloseTo(4.7, 2);
    expect(at(d, 2, 0.25)).toBeCloseTo(8.57, 2);
    for (let i = 0; i < 3; i++) expect(at(d, i, 0.75)).toBeCloseTo(9.0, 2);
  });
  it('6-4 コレクタの抵抗', () => {
    const d = tweakWaveData(getLessonStage(855), tweakCard('c6-amp', 855));
    const want = [[7.96, 8.36], [6.71, 7.58], [4.11, 5.98]];
    want.forEach(([a, b], i) => {
      expect(at(d, i, 0.025)).toBeCloseTo(a!, 2);
      expect(at(d, i, 0.075)).toBeCloseTo(b!, 2);
    });
  });
  it('6-5 片方を変える', () => {
    const d = tweakWaveData(getLessonStage(856), tweakCard('c6-astable', 856));
    expect(at(d, 0, 1.35)).toBeCloseTo(9.0, 1);
    expect(at(d, 0, 1.6)).toBeCloseTo(0.21, 1);
    expect(at(d, 1, 1.9)).toBeCloseTo(9.0, 1);
    expect(at(d, 1, 2.2)).toBeCloseTo(0.21, 1);
    expect(at(d, 2, 1.8)).toBeCloseTo(9.0, 1);
    expect(at(d, 2, 2.1)).toBeCloseTo(9.0, 1);
    expect(at(d, 2, 2.4)).toBeCloseTo(0.21, 1);
  });
});

describe('tweakReadings(第 6 章)', () => {
  const heats = (lessonId: string, stageId: number) => {
    const stage = getLessonStage(stageId);
    const card = tweakCard(lessonId, stageId);
    return card.options.map((_, i) => tweakReadings(stage, card, tweakBoard(stage, card, i)));
  };
  it('6-1 の電流と熱さ', () => {
    const r = heats('c6-led', 850);
    const text = r.map((x) => x.readings.map((y) => y.text).join(' '));
    ['4.64 mA', '10.1 mA', '20.6 mA', '63.6 mA'].forEach((t, i) => expect(text[i]).toContain(t));
    expect(r.map((x) => x.heat)).toEqual(['ok', 'ok', 'ok', 'burned']);
  });
  it('1-7 は変わらない', () => {
    const r = heats('c1-power', 808);
    expect(r.map((x) => x.heat)).toContain('hot');
    expect(r[r.length - 1]!.heat).toBe('burned');
  });
});
