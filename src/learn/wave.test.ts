import { describe, expect, it } from 'vitest';
import { allChapters, parseChapter } from './chapters';
import { getLessonStage } from './stages';
import { tweakBoard } from './tweak';
import type { LessonCard, WaveFigure } from './types';
import { WAVE_POINTS, tweakWaveData, waveArea, waveFigureData, waveSlope, waveYRange } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

function waveCard(lessonId: string, title: string, index = 0): WaveFigure {
  const l = allChapters().flatMap((c) => c.lessons).find((x) => x.id === lessonId)!;
  const figs = l.cards
    .filter((c) => c.title === title)
    .flatMap((c) => (c.kind === 'text' || c.kind === 'choice' || c.kind === 'number' ? [c.figure, ...(c.kind === 'choice' ? [c.answerFigure] : [])] : []))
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

const wf = (stage: number, over: Partial<WaveFigure> = {}): WaveFigure => ({ kind: 'wave', stage, show: 'reference', ...over });
const after = (d: WaveData, line: number, from: number): number[] => Array.from(d.lines[line]!.values).filter((_, i) => d.times[i]! >= from);

describe('waveFigureData(第 3 章)', () => {
  it('3-1 交流のグラフ', () => {
    const d = dataOf(waveCard('c3-ac', '交流のグラフ'));
    expect(at(d, 0, 0.025)).toBeCloseTo(5, 2);
    expect(at(d, 0, 0.075)).toBeCloseTo(-5, 2);
  });
  it('3-1 交流でも分圧', () => {
    const d = dataOf(waveCard('c3-ac', '交流でも分圧'));
    expect(d.lines).toHaveLength(2);
    expect(at(d, 0, 0.05)).toBeCloseTo(2.5, 2);
    expect(at(d, 0, 0.15)).toBeCloseTo(-2.5, 2);
    expect(at(d, 1, 0.05)).toBeCloseTo(5, 2);
  });
  it('3-3 半分だけ残る・逆向き', () => {
    const d = dataOf(waveCard('c3-halfwave', '半分だけ残る'));
    expect(at(d, 0, 0.025)).toBeCloseTo(4.26, 2);
    expect(at(d, 0, 0.075)).toBeLessThan(0.01);
    expect(at(d, 1, 0.075)).toBeCloseTo(-5, 2);
    const r = dataOf(wf(828, { probes: ['OUT'] }));
    expect(at(r, 0, 0.075)).toBeCloseTo(-4.26, 2);
    expect(Math.abs(at(r, 0, 0.025))).toBeLessThan(0.01);
  });
  it('3-4 リップル', () => {
    const d = dataOf(wf(825, { probes: ['OUT'] }));
    expect(Math.max(...after(d, 0, 0.4))).toBeCloseTo(3.99, 2);
    expect(Math.min(...after(d, 0, 0.4))).toBeCloseTo(3.66, 2);
    const e = dataOf(wf(825, { probes: ['OUT'], set: { p1: 0.0001 } }));
    expect(Math.max(...after(e, 0, 0.4))).toBeCloseTo(4.23, 2);
    expect(Math.min(...after(e, 0, 0.4))).toBeCloseTo(1.89, 2);
  });
  it('3-5 全波整流', () => {
    const d = dataOf(waveCard('c3-bridge', '全波整流'));
    expect(at(d, 0, 0.025)).toBeCloseTo(3.53, 2);
    expect(at(d, 0, 0.075)).toBeCloseTo(3.53, 2);
    expect(at(d, 0, 0.05)).toBeLessThan(0.01);
    expect(end(d, 0)).toBeCloseTo(3.53, 2);
    const f = dataOf(wf(826, { show: 'fixed' }));
    expect(at(f, 0, 0.025)).toBeCloseTo(3.53, 2);
    expect(at(f, 0, 0.075)).toBeLessThan(0.01);
    const g = dataOf(waveCard('c3-bridge', '平らにしやすい'));
    expect(Math.max(...after(g, 0, 0.4))).toBeCloseTo(3.26, 2);
    expect(Math.min(...after(g, 0, 0.4))).toBeCloseTo(3.14, 2);
  });
});

describe('tweakWaveData(第 3 章)', () => {
  it('3-1 周波数', () => {
    const c = tweakCard('c3-ac', 820);
    const d = tweakWaveData(getLessonStage(820), c);
    expect(d.lines.map((l) => l.label)).toEqual(['5 Hz', '10 Hz', '20 Hz']);
    expect(at(d, 0, 0.05)).toBeCloseTo(5, 2);
    expect(at(d, 0, 0.1)).toBeLessThan(0.01);
    expect(at(d, 1, 0.025)).toBeCloseTo(5, 2);
    expect(at(d, 2, 0.0125)).toBeCloseTo(4.99, 2);
    expect(at(d, 2, 0.05)).toBeLessThan(0.01);
    for (const i of [0, 1, 2]) expect(Math.max(...d.lines[i]!.values)).toBeGreaterThan(4.98);
    expect(tweakBoard(getLessonStage(820), c, 2).parts.find((p) => p.id === 'v1')?.params).toEqual({ amplitude: 5, hz: 20 });
  });
  it('3-4 容量', () => {
    const d = tweakWaveData(getLessonStage(825), tweakCard('c3-smooth', 825));
    expect(d.lines).toHaveLength(3);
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
  it('負の値は下にも余白', () => {
    const a = waveYRange(dataOf(waveCard('c3-ac', '交流のグラフ')).lines);
    expect(a.lo).toBeCloseTo(-6, 1);
    expect(a.hi).toBeCloseTo(6, 1);
    const b = waveYRange(dataOf(wf(828, { probes: ['OUT'] })).lines);
    expect(b.lo).toBeCloseTo(-4.68, 2);
    expect(b.hi).toBeCloseTo(0.43, 2);
    expect(waveYRange(dataOf(wf(810)).lines).lo).toBe(0);
  });
});

describe('waveSlope・waveArea(T316)', () => {
  const d = (): WaveData => dataOf(wf(812));
  const rel = (got: number, want: number): number => Math.abs(got - want) / Math.abs(want);
  it('傾き(τ = 1 秒)と電流の線', () => {
    expect(waveSlope(d(), 'OUT', 1)).toBeCloseTo(3.03, 2);
    expect(waveSlope(d(), 'OUT', 2)).toBeCloseTo(1.115, 2);
    const data = d();
    const i = data.lines.findIndex((l) => l.label === '電流');
    expect(rel(waveSlope(data, 'OUT', 1) * 1e-4, at(data, i, 1))).toBeLessThan(0.01);
    expect(rel(at(data, i, 1), 0.000303)).toBeLessThan(0.01);
  });
  it('面積', () => {
    expect(rel(waveArea(d(), '電流', 0, 3), 0.000461)).toBeLessThan(0.01);
    expect(Math.abs(waveArea(d(), '電流', 0, 0.4))).toBeLessThan(1e-7);
  });
  it('両端は線形補間、端は片側差分、ない線は Error', () => {
    const line: WaveData = { durationS: 2, startS: 0, endS: 2, times: new Float64Array([0, 1, 2]), lines: [{ label: 'a', kind: 'voltage', values: new Float64Array([0, 2, 6]) }] };
    expect(waveArea(line, 'a', 0.5, 1.5)).toBeCloseTo(0.5 * 1.5 + 0.5 * 3);
    expect(waveSlope(line, 'a', 0)).toBeCloseTo(2);
    expect(waveSlope(line, 'a', 1)).toBeCloseTo(3);
    expect(waveSlope(line, 'a', 2)).toBeCloseTo(4);
    expect(Number.isFinite(waveSlope(d(), 'OUT', 0))).toBe(true);
    expect(Number.isFinite(waveSlope(d(), 'OUT', 3))).toBe(true);
    expect(() => waveSlope(d(), 'nothing', 1)).toThrow('nothing');
    expect(() => waveArea(d(), 'nothing', 0, 1)).toThrow('nothing');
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
  it('hz は 100000 以下(T327)', () => {
    const hz = (value: number) => tw({ stage: 820, part: 'v1' }, [{ label: 'a', hz: 5 }, { label: 'b', hz: value }]);
    expect(() => parseChapter(hz(50000))).not.toThrow();
    expect(() => parseChapter(hz(100001))).toThrow('100000 以下');
  });
  it('wave', () => {
    expect(() => parseChapter(wave({ stage: 6 }))).toThrow('単元のステージではありません');
    expect(() => parseChapter(wave({ probes: ['nothing'] }))).toThrow('測定点');
    expect(() => parseChapter(wave({ stage: 812 }))).toThrow('混ぜ');
    expect(() => parseChapter(wave({ marks: Array.from({ length: 5 }, () => ({ t: 1, text: 'x' })) }))).toThrow('4 個');
    expect(() => parseChapter(wave({ marks: [{ t: 99, text: 'x' }] }))).toThrow();
    expect(() => parseChapter(wave({ marks: [{ text: 'x' }] }))).toThrow();
  });
  it('tweak', () => {
    expect(() => parseChapter(tw({}, [{ label: 'a', value: 1, flips: [1] }, { label: 'b', flips: [2] }]))).toThrow();
    expect(() => parseChapter(tw({}, [{ label: 'a', value: 1, hz: 5 }, { label: 'b', flips: [2] }]))).toThrow('1 つだけ');
    expect(() => parseChapter(tw({ stage: 812, part: 'r1' }, [{ label: 'a', hz: 5 }, { label: 'b', hz: 10 }]))).toThrow('交流電源');
    expect(() => parseChapter(tw({ stage: 812, part: 'r1' }, [{ label: 'a', flips: [1] }, { label: 'b', flips: [2] }]))).toThrow('スイッチ');
    expect(() => parseChapter(tw({}, [{ label: 'a', flips: [0.03] }, { label: 'b', flips: [2] }]))).toThrow();
    expect(() => parseChapter(tw({}, [{ label: 'a', flips: [99] }, { label: 'b', flips: [2] }]))).toThrow('観測時間');
    expect(() => parseChapter(tw({ probe: 'OUT' }))).toThrow('view');
    expect(() => parseChapter(tw({ view: 'graph' }))).toThrow();
  });
  it('tangents・areas(T316)', () => {
    const v = (over: Record<string, unknown>) => () => parseChapter(wave({ stage: 812, probes: ['OUT'], ...over }));
    const tan = (over: Record<string, unknown> = {}) => ({ probe: 'OUT', t: 1, ...over });
    const area = (over: Record<string, unknown> = {}) => ({ probe: 'OUT', from: 1, to: 2, ...over });
    expect(v({ tangents: [tan({ text: '傾き' }), tan({ t: 3 })], areas: [area({ text: 'x'.repeat(16) }), area()] })).not.toThrow();
    expect(v({ tangents: [tan({ probe: 'nothing' })] })).toThrow('図が描く線');
    expect(v({ tangents: [tan({ probe: '電流' })] })).toThrow('図が描く線');
    expect(v({ areas: [area({ probe: '電流' })] })).toThrow('図が描く線');
    expect(v({ tangents: [tan({ t: 3.1 })] })).toThrow('0〜3 秒');
    expect(v({ fromS: 1, areas: [area({ from: 0.5 })] })).toThrow('1〜3 秒');
    expect(v({ areas: [area({ from: 2, to: 1 })] })).toThrow('より大きく');
    expect(v({ tangents: [tan(), tan(), tan(), tan()] })).toThrow('1〜3 個');
    expect(v({ areas: [] })).toThrow('1〜2 個');
    expect(v({ areas: [area(), area(), area()] })).toThrow('1〜2 個');
    expect(v({ tangents: [tan({ text: 'x'.repeat(17) })] })).toThrow('16 文字');
    expect(v({ areas: [area({ text: '' })] })).toThrow('空でない');
  });
  it('fromS(T170)', () => {
    expect(() => parseChapter(wave({ fromS: 1, marks: [{ t: 1.5, text: 'x' }] }))).not.toThrow();
    expect(() => parseChapter(tw({ view: 'wave', fromS: 1 }))).not.toThrow();
    expect(() => parseChapter(wave({ fromS: 0 }))).toThrow('より大きく');
    expect(() => parseChapter(wave({ fromS: -1 }))).toThrow('より大きく');
    expect(() => parseChapter(wave({ fromS: 3 }))).toThrow('より小さく');
    expect(() => parseChapter(wave({ fromS: 1, marks: [{ t: 0.5, text: 'x' }] }))).toThrow('1〜3 秒');
    expect(() => parseChapter(tw({ fromS: 1 }))).toThrow('view');
    expect(() => parseChapter(tw({ view: 'wave', fromS: 3 }))).toThrow('より小さく');
  });
});

describe('fromS の計算(T170)', () => {
  const base = { kind: 'wave', stage: 810, show: 'reference' } as const;
  it('図: startS から durationS まで WAVE_POINTS 点、同じ時刻の値は fromS なしとほぼ同じ', () => {
    const stage = getLessonStage(810);
    const a = waveFigureData(stage, { ...base });
    const b = waveFigureData(stage, { ...base, fromS: 1 });
    expect(a.startS).toBe(0);
    expect(b.startS).toBe(1);
    expect(b.times).toHaveLength(WAVE_POINTS);
    expect(b.times[0]).toBeCloseTo(1);
    expect(b.times[WAVE_POINTS - 1]).toBeCloseTo(stage.durationS);
    const at2 = (d: WaveData, t: number) => d.lines[0]!.values[Math.round(((t - d.startS) / (d.durationS - d.startS)) * (WAVE_POINTS - 1))]!;
    expect(at2(b, 2)).toBeCloseTo(at2(a, 2), 2);
    expect(at2(b, 1)).toBeCloseTo(at2(a, 1), 2);
  });
  it('「動かす」も同じ', () => {
    const stage = getLessonStage(810);
    const card = { ...tweakCard('c2-time', 810) };
    const a = tweakWaveData(stage, { ...card });
    const b = tweakWaveData(stage, { ...card, fromS: 1 });
    expect(b.startS).toBe(1);
    expect(b.times[0]).toBeCloseTo(1);
    expect(b.times[WAVE_POINTS - 1]).toBeCloseTo(stage.durationS);
    expect(b.lines[0]!.values[WAVE_POINTS - 1]).toBeCloseTo(a.lines[0]!.values[WAVE_POINTS - 1]!, 2);
  });
});
