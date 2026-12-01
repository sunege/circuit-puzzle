import { describe, expect, it } from 'vitest';
import { allChapters, parseChapter } from './chapters';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { WAVE_POINTS, tweakWaveData, waveFigureData, waveYRange } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

function waveCard(lessonId: string, title: string, index = 0): WaveFigure {
  const l = allChapters().flatMap((c) => c.lessons).find((x) => x.id === lessonId)!;
  const figs = l.cards
    .filter((c) => c.title === title)
    .flatMap((c) => (c.kind === 'text' || c.kind === 'choice' || c.kind === 'number' ? [c.figure] : []))
    .filter((f): f is WaveFigure => f?.kind === 'wave');
  const f = figs[index];
  if (!f) throw new Error(`no wave ${title}`);
  return f;
}
function tweakCard(lessonId: string, stage: number): TweakCard {
  const l = allChapters().flatMap((c) => c.lessons).find((x) => x.id === lessonId)!;
  const c = l.cards.find((x): x is TweakCard => x.kind === 'tweak' && x.stage === stage);
  if (!c) throw new Error('no tweak');
  return c;
}
/** 時刻にいちばん近い点 */
function at(d: WaveData, line: number, t: number): number {
  const i = Math.round((t / d.durationS) * (WAVE_POINTS - 1));
  return d.lines[line]!.values[i]!;
}
const end = (d: WaveData, line: number): number => d.lines[line]!.values[WAVE_POINTS - 1]!;
const dataOf = (f: WaveFigure): WaveData => waveFigureData(getLessonStage(f.stage), f);

describe('waveFigureData', () => {
  it('2-1 時間のグラフ', () => {
    const d = dataOf(waveCard('c2-time', '時間のグラフ'));
    expect(d.times).toHaveLength(WAVE_POINTS);
    expect(d.times[WAVE_POINTS - 1]).toBeCloseTo(d.durationS);
    expect(at(d, 0, 1.4)).toBeLessThan(0.01);
    expect(at(d, 0, 1.6)).toBeCloseTo(3, 2);
    expect(end(d, 0)).toBeCloseTo(3, 2);
  });
  it('2-1 何秒で閉じた?', () => {
    const d = dataOf(waveCard('c2-time', '何秒で閉じた?'));
    expect(at(d, 0, 1.5)).toBeCloseTo(3, 2);
    expect(at(d, 0, 2.5)).toBeCloseTo(4.5, 2);
  });
  it('812: OUT・電流・p1 を 10 µF', () => {
    const f = waveCard('c2-tau', '1 τ で 63%');
    const d = dataOf(f);
    expect(d.lines).toHaveLength(1);
    expect(at(d, 0, 1.5)).toBeCloseTo(3.16, 2);
    expect(end(d, 0)).toBeCloseTo(4.59, 2);
    expect(dataOf(f)).toBe(d); // メモ化
    const i = dataOf(waveCard('c2-capacitor', '電流は減っていく'));
    expect(i.lines[0]!.kind).toBe('current');
    expect(at(i, 0, 0.5)).toBeCloseTo(0.0004995, 6);
    expect(at(i, 0, 1.5) * 1000).toBeCloseTo(0.184, 3);
    expect(end(i, 0) * 1000).toBeCloseTo(0.041, 3);
    const five = dataOf(waveCard('c2-tau', '5 τ たつと?'));
    expect(at(five, 0, 1)).toBeCloseTo(4.97, 2);
    expect(end(five, 0)).toBeCloseTo(5, 2);
  });
  it('2-4 下がり方', () => {
    const d = dataOf(waveCard('c2-discharge', '下がり方'));
    expect(at(d, 0, 1)).toBeCloseTo(3.16, 2);
    expect(at(d, 0, 2)).toBeCloseTo(4.32, 2);
    expect(at(d, 0, 3)).toBeCloseTo(1.59, 2);
    expect(end(d, 0)).toBeCloseTo(0.585, 2);
  });
});

describe('tweakWaveData', () => {
  it('810 閉じる時刻', () => {
    const c = tweakCard('c2-time', 810);
    const d = tweakWaveData(getLessonStage(810), c);
    expect(d.lines.map((l) => l.label)).toEqual(['0.5 秒', '1.5 秒', '2.5 秒']);
    expect(at(d, 0, 0.6)).toBeCloseTo(3, 2);
    expect(at(d, 2, 2.4)).toBeLessThan(0.01);
    expect(at(d, 2, 2.9)).toBeCloseTo(3, 2);
    expect(tweakWaveData(getLessonStage(810), c)).toBe(d);
  });
  it('814 固定部品の時刻', () => {
    const c = tweakCard('c2-discharge', 814);
    const d = tweakWaveData(getLessonStage(814), c);
    const i = d.lines.findIndex((l) => l.label === '1・2・3 秒');
    expect(at(d, i, 2)).toBeCloseTo(1.17, 2);
    expect(at(d, i, 3)).toBeCloseTo(3.58, 2);
    expect(end(d, i)).toBeCloseTo(1.33, 1);
  });
  it('813 抵抗・812 容量', () => {
    const c = tweakCard('c2-tau', 813);
    const d = tweakWaveData(getLessonStage(813), c);
    const k47 = d.lines.findIndex((l) => l.label.includes('47'));
    const k47b = d.lines.findIndex((l) => l.label.includes('4.7'));
    expect(end(d, k47)).toBeCloseTo(1.59, 2);
    expect(at(d, k47b, 1)).toBeCloseTo(4.09, 2);
    const e = tweakWaveData(getLessonStage(812), tweakCard('c2-capacitor', 812));
    expect(e.lines).toHaveLength(3);
    expect(e.lines.every((l) => l.kind === 'voltage')).toBe(true);
  });
});

describe('waveYRange', () => {
  it('0 を含み上に余白', () => {
    const d = dataOf(waveCard('c2-time', '時間のグラフ'));
    const r = waveYRange(d.lines);
    expect(r.lo).toBe(0);
    expect(r.hi).toBeGreaterThan(3);
    expect(r.hi).toBeLessThanOrEqual(3.6);
    expect(waveYRange(d.lines, [{ v: 5, text: 'x' }]).hi).toBeGreaterThan(5);
  });
});

describe('wave・flips の検証の拒否', () => {
  const withCard = (c: unknown) => {
    const ch = JSON.parse(JSON.stringify(allChapters()[1])) as { lessons: { cards: unknown[] }[] };
    ch.lessons = [{ ...ch.lessons[0]!, cards: [c] }];
    return ch;
  };
  const wave = (over: Record<string, unknown>) => withCard({ kind: 'text', title: 't', body: ['x'], figure: { kind: 'wave', stage: 810, show: 'reference', ...over } });
  const tw = (over: Record<string, unknown>, opts: unknown[] = [{ label: 'a', flips: [1] }, { label: 'b', flips: [2] }]) =>
    withCard({ kind: 'tweak', title: 't', stage: 810, part: 'p1', prompt: 'p', options: opts, ...over });
  it('受け入れ', () => {
    expect(() => parseChapter(wave({ marks: [{ t: 1, v: 3, text: 'x' }] }))).not.toThrow();
    expect(() => parseChapter(tw({ view: 'wave' }))).not.toThrow();
  });
  it('wave', () => {
    expect(() => parseChapter(wave({ stage: 6 }))).toThrow('単元の面ではありません');
    expect(() => parseChapter(wave({ probes: ['nothing'] }))).toThrow('測定点');
    expect(() => parseChapter(wave({ stage: 812 }))).toThrow('混ぜ');
    expect(() => parseChapter(wave({ marks: Array.from({ length: 5 }, () => ({ t: 1, text: 'x' })) }))).toThrow('4 個');
    expect(() => parseChapter(wave({ marks: [{ t: 99, text: 'x' }] }))).toThrow();
    expect(() => parseChapter(wave({ marks: [{ text: 'x' }] }))).toThrow();
  });
  it('tweak', () => {
    expect(() => parseChapter(tw({}, [{ label: 'a', value: 1, flips: [1] }, { label: 'b', flips: [2] }]))).toThrow();
    expect(() => parseChapter(tw({ stage: 812, part: 'r1' }, [{ label: 'a', flips: [1] }, { label: 'b', flips: [2] }]))).toThrow('スイッチ');
    expect(() => parseChapter(tw({}, [{ label: 'a', flips: [0.05] }, { label: 'b', flips: [2] }]))).toThrow();
    expect(() => parseChapter(tw({}, [{ label: 'a', flips: [99] }, { label: 'b', flips: [2] }]))).toThrow('観測時間');
    expect(() => parseChapter(tw({ probe: 'OUT' }))).toThrow('view');
    expect(() => parseChapter(tw({ view: 'graph' }))).toThrow();
  });
});
