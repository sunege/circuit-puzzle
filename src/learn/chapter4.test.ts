// 第 4 章(T159): 単元の面・波形・「動かす」の setting。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, getLesson, parseChapter } from './chapters';
import { getLessonStage } from './stages';
import { tweakBoard, tweakReadings } from './tweak';
import type { LessonCard, WaveFigure } from './types';
import { WAVE_POINTS, tweakWaveData, waveFigureData, waveYRange } from './wave';
import type { WaveData } from './wave';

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

describe('第 4 章の単元の面', () => {
  const run = (id: number, edit: (b: BoardState) => BoardState) => {
    const stage = getLessonStage(id);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, edit(stage.reference), stage.fixedWires));
    return ev;
  };
  const wrong = (id: number, edit: (b: BoardState) => BoardState) => {
    const ev = run(id, edit);
    expect(ev.issues, `${id}`).toEqual([]);
    expect(ev.judge?.passed, `${id}`).toBe(false);
  };
  const val = (v: number) => (b: BoardState): BoardState => ({ ...b, parts: b.parts.map((p) => ({ ...p, value: v })) });
  const none = (b: BoardState): BoardState => ({ ...b, parts: [] });
  it('想定解が合格する', () => {
    for (const id of [830, 831, 832, 833, 834, 835, 836, 837]) expect(run(id, (b) => b).judge?.passed, `${id}`).toBe(true);
  });
  it('間違いの盤は通らない', () => {
    for (const s of [0.5, 0.411, 0.25]) wrong(830, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, setting: s })) }));
    wrong(830, none);
    for (const timing of [{ start: 0, flips: [0.7] }, { start: 0, flips: [1] }, { start: 1, flips: [0.5, 1, 1.5] }] as const) {
      wrong(832, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, timing: { start: timing.start as 0 | 1, flips: [...timing.flips] } })) }));
    }
    wrong(832, none);
    for (const v of [0.000001, 0.0001]) wrong(834, val(v));
    wrong(834, none);
    for (const v of [1000, 47000]) wrong(835, val(v));
    wrong(835, none);
    for (const v of [4700, 20000]) wrong(836, val(v));
    wrong(836, none);
  });
  it('830 の 0.32 は合格する', () => {
    expect(run(830, (b) => ({ ...b, parts: b.parts.map((p) => ({ ...p, setting: 0.32 })) })).judge?.passed).toBe(true);
  });
});

describe('waveFigureData(第 4 章)', () => {
  it('4-1 容量を回す部品も', () => {
    const d = dataOf(waveCard('c4-pot', '容量を回す部品も'));
    expect(at(d, 0, 0.2)).toBeLessThan(0.05);
    expect(at(d, 0, 0.5)).toBeCloseTo(3.07, 2);
    expect(end(d, 0)).toBeCloseTo(5, 2);
  });
  it('4-2', () => {
    const d = dataOf(waveCard('c4-square', '切替スイッチで作る'));
    for (const t of [0.25, 1.25]) expect(at(d, 0, t)).toBeCloseTo(5, 2);
    for (const t of [0.75, 1.75]) expect(at(d, 0, t)).toBeLessThan(0.01);
    const e = dataOf(waveCard('c4-square', '周期は?'));
    expect(at(e, 0, 0.25)).toBeCloseTo(5, 2);
    expect(at(e, 0, 0.75)).toBeLessThan(0.01);
    expect(at(e, 0, 1.25)).toBeCloseTo(5, 2);
  });
  it('4-3', () => {
    const d = dataOf(waveCard('c4-lowpass', '角が丸くなる'));
    expect(d.lines).toHaveLength(2);
    expect(at(d, 0, 0.1)).toBeCloseTo(3.17, 2);
    expect(at(d, 0, 0.5)).toBeCloseTo(4.92, 2);
    expect(at(d, 0, 0.6)).toBeCloseTo(1.82, 2);
    expect(at(d, 0, 1)).toBeCloseTo(0.08, 2);
    expect(at(d, 1, 0.25)).toBeCloseTo(5, 2);
    expect(at(d, 1, 0.75)).toBeLessThan(0.01);
    const s = dataOf(waveCard('c4-lowpass', '小さな波になった'));
    const tail = range(s, 0, 1, 2);
    expect(Math.min(...tail)).toBeCloseTo(1.2, 2);
    expect(Math.max(...tail)).toBeCloseTo(2.69, 2);
  });
  it('4-4', () => {
    const d = dataOf(waveCard('c4-highpass', 'とげが出る'));
    expect(at(d, 0, 0.1)).toBeCloseTo(0.6, 2);
    expect(Math.abs(at(d, 0, 0.25))).toBeLessThan(0.03);
    expect(at(d, 0, 0.5)).toBeCloseTo(-4.9, 2);
    expect(at(d, 0, 0.6)).toBeCloseTo(-0.6, 2);
    expect(at(d, 0, 1)).toBeCloseTo(4.9, 2);
    expect(at(d, 1, 0.5)).toBeLessThan(0.01);
    const r = waveYRange(d.lines);
    expect(r.lo).toBeCloseTo(-5.89, 2);
    expect(r.hi).toBeCloseTo(5.99, 2);
  });
  it('4-5', () => {
    const a = dataOf(waveCard('c4-divlow', '分けるだけだと'));
    expect(at(a, 0, 0.25)).toBeCloseTo(3, 2);
    expect(at(a, 0, 0.75)).toBeLessThan(0.01);
    expect(at(a, 1, 0.25)).toBeCloseTo(6, 2);
    const b = dataOf(waveCard('c4-divlow', 'コンデンサを足すと'));
    expect(at(b, 0, 0.05)).toBeCloseTo(1.97, 2);
    expect(at(b, 0, 0.25)).toBeCloseTo(2.98, 2);
    expect(at(b, 0, 0.6)).toBeCloseTo(0.41, 2);
    expect(Math.max(...b.lines[0]!.values)).toBeCloseTo(3, 2);
  });
});

describe('回路の図・読み値(第 4 章)', () => {
  it('つまみを回そう', () => {
    const stage = getLessonStage(830);
    const card = tweakCard('c4-pot', 830);
    const rs = [0, 1, 2].map((i) => tweakReadings(stage, card, tweakBoard(stage, card, i)));
    expect(rs.map((r) => r.readings.find((x) => x.label === 'OUT')?.text)).toEqual(['2.25 V', '4.50 V', '6.75 V']);
    expect(rs.map((r) => r.heat)).toEqual(['ok', 'ok', 'ok']);
  });
  it('setting は value を変えない', () => {
    const stage = getLessonStage(830);
    const card = tweakCard('c4-pot', 830);
    const b = tweakBoard(stage, card, 2);
    const p = b.parts.find((x) => x.id === 'p1')!;
    expect(p.setting).toBe(0.75);
    expect(p.value).toBe(10000);
    const base = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
    expect(b.parts.filter((x) => x.id !== 'p1')).toEqual(base.parts.filter((x) => x.id !== 'p1'));
  });
});

describe('tweakWaveData(第 4 章)', () => {
  it('4-1 容量', () => {
    const d = tweakWaveData(getLessonStage(831), tweakCard('c4-pot', 831));
    expect(d.lines.map((l) => l.label)).toEqual(['0%(10 µF)', '50%(31.6 µF)', '100%(100 µF)']);
    expect(at(d, 0, 0.3)).toBeCloseTo(3.17, 2);
    expect(at(d, 2, 1.2)).toBeCloseTo(3.16, 2);
    expect(end(d, 2)).toBeCloseTo(4.7, 2);
  });
  it('4-2 周波数', () => {
    const d = tweakWaveData(getLessonStage(833), tweakCard('c4-square', 833));
    expect(at(d, 1, 0.3)).toBeLessThan(0.01);
    expect(at(d, 1, 0.6)).toBeCloseTo(5, 2);
    expect(at(d, 2, 0.125)).toBeLessThan(0.01);
    expect(at(d, 2, 0.375)).toBeCloseTo(5, 2);
  });
  it('4-3 容量', () => {
    const d = tweakWaveData(getLessonStage(834), tweakCard('c4-lowpass', 834));
    expect(at(d, 0, 0.25)).toBeCloseTo(5, 2);
    expect(at(d, 0, 0.75)).toBeLessThan(0.01);
    expect(Math.max(...d.lines[2]!.values)).toBeCloseTo(2.69, 2);
  });
  it('4-4 抵抗', () => {
    const d = tweakWaveData(getLessonStage(835), tweakCard('c4-highpass', 835));
    expect(Math.abs(at(d, 0, 0.1))).toBeLessThan(0.01);
    expect(at(d, 2, 0.25)).toBeCloseTo(2.91, 2);
    expect(Math.min(...d.lines[2]!.values)).toBeCloseTo(-3.655, 2);
  });
  it('4-5 下の抵抗', () => {
    const d = tweakWaveData(getLessonStage(836), tweakCard('c4-divlow', 836));
    expect([0, 1, 2].map((i) => Math.max(...d.lines[i]!.values))).toEqual([
      expect.closeTo(1.92, 2),
      expect.closeTo(3, 2),
      expect.closeTo(4, 2),
    ]);
  });
});

describe('setting の検証の拒否', () => {
  const chapter = (opts: unknown[], stage = 830, part = 'p1') => {
    const c = JSON.parse(JSON.stringify(allChapters()[3])) as { lessons: { cards: unknown[] }[] };
    c.lessons = [{ ...c.lessons[0]!, cards: [{ kind: 'tweak', title: 't', stage, part, prompt: 'p', options: opts }] }];
    return c;
  };
  const ok = { label: 'b', setting: 0.5 };
  it('受け入れ', () => {
    expect(() => parseChapter(chapter([{ label: 'a', setting: 0.25 }, ok]))).not.toThrow();
  });
  it('拒否', () => {
    expect(() => parseChapter(chapter([{ label: 'a', value: 10000, setting: 0.25 }, ok]))).toThrow();
    expect(() => parseChapter(chapter([{ label: 'a', setting: 0.25 }, ok], 834))).toThrow(); // コンデンサ(固定)
    expect(() => parseChapter(chapter([{ label: 'a', setting: 0.25 }, ok], 835))).toThrow(); // 抵抗
    for (const s of [-0.1, 1.5, 0.3333]) expect(() => parseChapter(chapter([{ label: 'a', setting: s }, ok]))).toThrow();
  });
});
