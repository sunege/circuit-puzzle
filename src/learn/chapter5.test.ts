// 第 5 章(T161): データ・単元の面・波形。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId } from './chapters';
import { worldLearnTarget } from './progress';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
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

describe('第 5 章のデータ', () => {
  it('単元とカードの数', () => {
    const c5 = allChapters()[4]!;
    expect(c5.lessons.map((l) => l.id)).toEqual(['c5-coil', 'c5-spark', 'c5-lc', 'c5-damp', 'c5-lcfilter', 'c5-pi']);
    expect(c5.lessons.map((l) => l.cards.length)).toEqual([9, 7, 8, 7, 7, 6]);
    expect(lessonNo('c5-damp')).toBe('5-4');
    expect(nextLessonId('c5-pi')).toBe('c6-led');
  });
  it('面との対応', () => {
    const ids = (n: number) => lessonsForStage(n).map((l) => l.id);
    expect(ids(16)).toEqual(['c5-coil']);
    expect(ids(17)).toEqual(['c5-spark']);
    expect(ids(34)).toEqual(['c5-lc']);
    expect(ids(18)).toEqual(['c5-lc', 'c5-damp']);
    expect(ids(19)).toEqual(['c5-lcfilter']);
    expect(ids(20)).toEqual(['c5-pi']);
    expect(chaptersForWorld(3).map((c) => c.id)).toEqual([5]);
    expect(worldLearnTarget(chaptersForWorld(3), createInitialSave()).id).toBe(5);
  });
});

describe('第 5 章の単元の面', () => {
  const run = (id: number, edit: (b: BoardState) => BoardState) => {
    const stage = getLessonStage(id);
    return evaluateBoard(stage, withFixedParts(stage.fixedParts, edit(stage.reference), stage.fixedWires));
  };
  const wrong = (id: number, edit: (b: BoardState) => BoardState) => {
    const ev = run(id, edit);
    expect(ev.issues, `${id}`).toEqual([]);
    expect(ev.judge?.passed, `${id}`).toBe(false);
  };
  const val = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: v })) });
  const none = (b: BoardState): BoardState => ({ ...b, parts: [] });
  it('想定解が合格する', () => {
    for (let id = 840; id <= 847; id++) {
      const ev = run(id, (b) => b);
      expect(ev.judge?.passed, `${id}`).toBe(true);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
    }
    expect(run(841, (b) => b).sim?.spark ?? null).toBeNull();
  });
  it('間違いの盤は通らない', () => {
    for (const v of [1, 3.3]) wrong(840, val(v));
    wrong(840, none);
    wrong(841, none);
    wrong(841, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, x: 4, y: 8, rot: 180 })) }));
    for (const v of [0.00001, 0.001]) wrong(842, val(v));
    wrong(842, none);
    for (const v of [22, 1000]) wrong(843, val(v));
    wrong(843, none);
    for (const v of [0.00001, 0.001]) wrong(844, val(v));
    wrong(844, none);
    for (const v of [0.00001, 0.0001]) wrong(846, val(v));
    wrong(846, none);
  });
  it('841 のダイオードなしは火花', () => {
    const ev = run(841, none);
    expect(ev.sim?.spark).toBeTruthy();
    expect(ev.sim?.spark?.volts ?? 0).toBeGreaterThan(1000);
  });
});

describe('waveFigureData(第 5 章)', () => {
  it('5-1', () => {
    const d = dataOf(waveCard('c5-coil', '電流はゆっくり'));
    expect(at(d, 0, 0.19)).toBeLessThan(0.0001);
    expect(at(d, 0, 0.3)).toBeCloseTo(0.0317, 4);
    expect(at(d, 0, 0.5)).toBeCloseTo(0.0475, 4);
    expect(end(d, 0)).toBeCloseTo(0.0499, 4);
    const e = dataOf(waveCard('c5-coil', 'コンデンサと逆'));
    expect(at(e, 0, 0.19)).toBeLessThan(0.01);
    expect(at(e, 0, 0.2)).toBeCloseTo(4.95, 2);
    expect(at(e, 0, 0.3)).toBeCloseTo(1.83, 2);
    expect(end(e, 0)).toBeLessThan(0.01);
  });
  it('5-2', () => {
    const a = dataOf(waveCard('c5-spark', '電流が消える'));
    expect(at(a, 0, 0.99)).toBeCloseTo(0.0499, 4);
    expect(at(a, 0, 1)).toBeLessThan(0.0001);
    expect(at(a, 0, 1.5)).toBeLessThan(0.0001);
    const b = dataOf(waveCard('c5-spark', 'なめらかに減る'));
    expect(at(b, 0, 1)).toBeCloseTo(0.0498, 4);
    expect(at(b, 0, 1.1)).toBeCloseTo(0.0124, 4);
    expect(at(b, 0, 1.2)).toBeLessThan(0.0001);
  });
  it('5-3', () => {
    const d = dataOf(waveCard('c5-lc', '揺れた!'));
    expect(at(d, 0, 0.5)).toBeCloseTo(5.0, 2);
    expect(at(d, 0, 0.6)).toBeCloseTo(-4.97, 2);
    expect(at(d, 0, 0.7)).toBeCloseTo(4.95, 2);
    expect(at(d, 0, 1.1)).toBeCloseTo(4.81, 2);
    expect(at(d, 0, 1.5)).toBeCloseTo(4.65, 2);
    const r = waveYRange(d.lines);
    expect(r.lo).toBeCloseTo(-5.97, 2);
    expect(r.hi).toBeCloseTo(6.0, 2);
  });
  it('5-4', () => {
    const d = dataOf(waveCard('c5-damp', 'だんだん小さく'));
    expect(at(d, 0, 0.6)).toBeCloseTo(-3.01, 2);
    expect(at(d, 0, 0.7)).toBeCloseTo(1.81, 2);
    expect(at(d, 0, 0.9)).toBeCloseTo(0.65, 2);
    expect(at(d, 0, 1.1)).toBeCloseTo(0.235, 2);
    expect(at(d, 0, 1.5)).toBeCloseTo(0.03, 2);
    const k = dataOf(waveCard('c5-damp', '1 kΩ では?'));
    expect(minOf(range(k, 0, 0.5, 1.5))).toBeGreaterThanOrEqual(0);
    expect(at(k, 0, 0.7)).toBeCloseTo(0.6, 2);
  });
  it('5-5', () => {
    const d = dataOf(waveCard('c5-lcfilter', '細かい波が消えた'));
    expect(d.lines.length).toBeGreaterThanOrEqual(2);
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(2.18, 2);
    expect(minOf(d.lines[0]!.values)).toBeCloseTo(-2.15, 2);
    expect(maxOf(d.lines[1]!.values)).toBeCloseTo(2.99, 2);
    const r = dataOf(waveCard('c5-lcfilter', '抵抗で取ると?'));
    expect(maxOf(r.lines[0]!.values)).toBeCloseTo(1.26, 2);
    expect(maxOf(r.lines[1]!.values)).toBeCloseTo(2.99, 2);
    const b = dataOf(waveCard('c5-lcfilter', '1000 µF では?'));
    expect(maxOf(b.lines[0]!.values)).toBeCloseTo(4.67, 2);
    expect(maxOf(b.lines[0]!.values)).toBeGreaterThan(3);
  });
  it('5-6', () => {
    const d = dataOf(waveCard('c5-pi', 'コンデンサ 1 個だと'));
    expect(ripple(d, 0)).toBeCloseTo(0.51, 2);
  });
});

describe('tweakWaveData(第 5 章)', () => {
  it('5-1 コイル', () => {
    const d = tweakWaveData(getLessonStage(840), tweakCard('c5-coil', 840));
    expect(d.lines.map((l) => l.label)).toEqual(['1 H', '3.3 H', '10 H']);
    expect(at(d, 0, 0.25)).toBeCloseTo(0.0496, 4);
    expect(at(d, 1, 0.3)).toBeCloseTo(0.0475, 4);
    expect(at(d, 2, 0.3)).toBeCloseTo(0.0317, 4);
  });
  it('5-3 容量', () => {
    const d = tweakWaveData(getLessonStage(842), tweakCard('c5-lc', 842));
    expect(at(d, 2, 0.8)).toBeCloseTo(-4.94, 2);
    expect(at(d, 2, 1.15)).toBeCloseTo(4.866, 2);
    expect(minOf(range(d, 0, 0.5, 1.5))).toBeCloseTo(-4.88, 2);
  });
  it('5-4 抵抗', () => {
    const d = tweakWaveData(getLessonStage(843), tweakCard('c5-damp', 843));
    expect(d.lines.map((l) => l.label)).toEqual(['22 Ω', '100 Ω', '1 kΩ']);
    expect(at(d, 0, 0.7)).toBeCloseTo(3.975, 2);
    expect(at(d, 0, 1.5)).toBeCloseTo(1.566, 2);
    expect(minOf(range(d, 2, 0.5, 1.5))).toBeGreaterThanOrEqual(0);
  });
  it('5-5 容量', () => {
    const d = tweakWaveData(getLessonStage(844), tweakCard('c5-lcfilter', 844));
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(2.26, 2);
    expect(maxOf(d.lines[1]!.values)).toBeCloseTo(2.18, 2);
    expect(maxOf(d.lines[2]!.values)).toBeCloseTo(4.67, 2);
  });
  it('5-6 2 個目のコンデンサ', () => {
    const d = tweakWaveData(getLessonStage(846), tweakCard('c5-pi', 846));
    expect(d.lines.map((l) => l.label)).toEqual(['なし', '100 µF', '1000 µF']);
    expect(ripple(d, 0)).toBeCloseTo(0.42, 2);
    expect(ripple(d, 1)).toBeCloseTo(0.54, 2);
    expect(ripple(d, 2)).toBeCloseTo(0.034, 2);
    expect(ripple(d, 1)).toBeGreaterThan(ripple(d, 0));
  });
});
