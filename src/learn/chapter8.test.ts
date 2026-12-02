// 第 8 章(T168): データ・単元の面(箱・故障)・波形。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { evaluateBoard } from '../stages/evaluate';
import { isCorrectChoice } from '../stages/blackBox';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId } from './chapters';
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
const spread = (v: ArrayLike<number>): number => maxOf(v) - minOf(v);
const ids = (n: number) => lessonsForStage(n).map((l) => l.id);

describe('第 8 章のデータ', () => {
  it('単元とカードの数', () => {
    const c8 = allChapters()[7]!;
    expect(c8.lessons.map((l) => l.id)).toEqual(['c8-ohm', 'c8-cap', 'c8-diode', 'c8-trace', 'c8-two']);
    expect(c8.lessons.map((l) => l.cards.length)).toEqual([8, 9, 8, 9, 8]);
    expect(lessonNo('c8-diode')).toBe('8-3');
    expect(nextLessonId('c8-two')).toBe('c9-bias');
  });
  it('面との対応', () => {
    expect(ids(44)).toEqual(['c8-ohm']);
    expect(ids(45)).toEqual(['c8-cap']);
    expect(ids(42)).toEqual(['c8-cap']);
    expect(ids(46)).toEqual(['c8-diode']);
    expect(ids(43)).toEqual(['c8-trace']);
    expect(ids(47)).toEqual(['c8-two']);
    expect(ids(40)).toEqual(['c1-tester']);
    expect(chaptersForWorld(6).map((c) => c.id)).toEqual([1, 8]);
  });
});

describe('第 8 章の単元の面', () => {
  const full = (id: number) => {
    const stage = getLessonStage(id);
    return { stage, board: withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires) };
  };
  const evalOf = (id: number, edit?: (b: BoardState) => BoardState) => {
    const { stage, board } = full(id);
    return evaluateBoard(stage, edit ? edit(board) : board);
  };
  it('箱の面: 正解の選択肢と想定解の OUT', () => {
    const expected: Record<number, [number, number | null]> = { 880: [1, 1.623], 885: [0, 0.782], 889: [1, null] };
    for (const [k, [correct, out]] of Object.entries(expected)) {
      const id = Number(k);
      const ev = evalOf(id);
      const box = getLessonStage(id).blackBox!;
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(false);
      box.choices.forEach((_, i) => expect(isCorrectChoice(box, i), `${id} ${i}`).toBe(i === correct));
      if (out !== null) {
        const d = waveFigureData(getLessonStage(id), { kind: 'wave', stage: id, show: 'reference', probes: ['OUT'] });
        const v = d.lines[0]!.values;
        expect(v[v.length - 1]!).toBeCloseTo(out, 2);
      }
    }
  });
  it('図だけ・「動かす」の面は想定解が合格する', () => {
    for (const id of [881, 882, 883, 886, 888]) {
      const ev = evalOf(id);
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
  it('故障の面: 正しい部品を直すと合格、直さない・違う部品は不合格', () => {
    for (const [id, right, wrongPart] of [[884, 'r1', 'c1'], [887, 'c1', 'c2']] as const) {
      const good = evalOf(id);
      expect(good.issues, `${id}`).toEqual([]);
      expect(good.burned, `${id}`).toHaveLength(0);
      expect(good.hot, `${id}`).toHaveLength(0);
      expect(good.judge?.passed, `${id}`).toBe(true);
      expect(getLessonStage(id).reference.repaired).toEqual([right]);
      const none = evalOf(id, (b) => ({ ...b, repaired: [] }));
      expect(none.issues, `${id}`).toEqual([]);
      expect(none.judge?.passed, `${id}`).toBe(false);
      const wrong = evalOf(id, (b) => ({ ...b, repaired: [wrongPart] }));
      expect(wrong.issues, `${id}`).toEqual([]);
      expect(wrong.judge?.passed, `${id}`).toBe(false);
    }
  });
});

describe('waveFigureData(第 8 章)', () => {
  it('8-2 高さでは分からない', () => {
    const d = dataOf(waveCard('c8-cap', '高さでは分からない'));
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(5, 1);
    expect(at(d, 1, 0.1)).toBeCloseTo(3.17, 2);
    expect(at(d, 1, 0.47)).toBeCloseTo(4.95, 2);
    expect(at(d, 1, 0.6)).toBeCloseTo(1.82, 2);
  });
  it('8-2 容量は?', () => {
    const d = dataOf(waveCard('c8-cap', '容量は?'));
    expect(at(d, 1, 0.47)).toBeCloseTo(3.16, 2);
    expect(maxOf(d.lines[1]!.values)).toBeCloseTo(3.27, 2);
  });
  it('8-2 これは何?', () => {
    const d = dataOf(waveCard('c8-cap', 'これは何?'));
    expect(at(d, 1, 0.1)).toBeCloseTo(2.5, 2);
    expect(at(d, 1, 0.4)).toBeCloseTo(2.5, 2);
    expect(at(d, 1, 0.6)).toBeCloseTo(0, 2);
  });
  it('8-2 速すぎる', () => {
    const d = dataOf(waveCard('c8-cap', '速すぎる'));
    expect(d.durationS).toBe(3);
    expect(at(d, 0, 0.6)).toBeCloseTo(5.71, 2);
    expect(at(d, 0, 1.5)).toBeCloseTo(9.0, 2);
  });
  it('8-2 どちらが値違い?', () => {
    const d = dataOf(waveCard('c8-cap', 'どちらが値違い?'));
    expect(maxOf(d.lines[0]!.values)).toBeCloseTo(0.0089, 4);
    expect(at(d, 0, 1.5)).toBeCloseTo(0, 4);
  });
  it('8-3 コンデンサとまぎらわしい', () => {
    const d = dataOf(waveCard('c8-diode', 'コンデンサとまぎらわしい'));
    expect(minOf(d.lines[0]!.values)).toBeGreaterThan(8.99);
    expect(at(d, 1, 0.01)).toBeCloseTo(0.93, 2);
    expect(at(d, 1, 0.1)).toBeCloseTo(5.7, 2);
    expect(at(d, 1, 0.5)).toBeCloseTo(8.94, 2);
  });
  it('8-4 元気なときの波形', () => {
    const d = dataOf(waveCard('c8-trace', '元気なときの波形'));
    expect(d.durationS).toBe(2);
    expect(spread(range(d, 0, 1, 2))).toBeCloseTo(0.35, 1);
    expect(spread(range(d, 1, 1, 2))).toBeLessThan(0.1);
    expect(at(d, 1, 2)).toBeCloseTo(4.3, 2);
  });
  it('8-4 どこが壊れた?', () => {
    const d = dataOf(waveCard('c8-trace', 'どこが壊れた?'));
    expect(spread(range(d, 0, 1, 2))).toBeCloseTo(1.99, 1);
    expect(spread(range(d, 1, 1, 2))).toBeCloseTo(0.3, 1);
  });
  it('8-5 直列なら・並列なら・これは?', () => {
    const s = dataOf(waveCard('c8-two', '直列なら'));
    expect(at(s, 0, 0.003)).toBeCloseTo(2.55, 2);
    expect(at(s, 0, 0.49)).toBeCloseTo(4.78, 2);
    const p = dataOf(waveCard('c8-two', '並列なら'));
    expect(at(p, 1, 0.003)).toBeCloseTo(0.19, 2);
    expect(at(p, 1, 0.1)).toBeCloseTo(2.64, 2);
    expect(at(p, 1, 0.49)).toBeCloseTo(3.43, 2);
    const q = dataOf(waveCard('c8-two', 'これは?'));
    expect(at(q, 0, 0.49)).toBeCloseTo(4.96, 2);
  });
});

describe('tweakWaveData(第 8 章)', () => {
  it('8-2 容量を変えよう', () => {
    const d = tweakWaveData(getLessonStage(882), tweakCard('c8-cap', 882));
    expect(d.lines.map((l) => l.label)).toEqual(['10 µF', '100 µF', '1000 µF']);
    [5.0, 3.17, 0.48].forEach((v, i) => expect(at(d, i, 0.1)).toBeCloseTo(v, 2));
    [5.0, 4.96, 1.96].forEach((v, i) => expect(maxOf(d.lines[i]!.values)).toBeCloseTo(v, 2));
  });
  it('8-4 C1 を変えよう', () => {
    const d = tweakWaveData(getLessonStage(887), tweakCard('c8-trace', 887));
    expect(d.lines.map((l) => l.label)).toEqual(['1000 µF', '470 µF', '100 µF']);
    [0.35, 0.72, 1.69].forEach((v, i) => expect(spread(range(d, i, 1, 2))).toBeCloseTo(v, 1));
  });
  it('8-5 中の抵抗を変えよう', () => {
    const d = tweakWaveData(getLessonStage(888), tweakCard('c8-two', 888));
    expect(d.lines.map((l) => l.label)).toEqual(['1 kΩ', '2.2 kΩ', '4.7 kΩ']);
    [2.55, 3.46, 4.13].forEach((v, i) => expect(at(d, i, 0.003)).toBeCloseTo(v, 2));
  });
});

describe('tweakReadings(第 8 章)', () => {
  const rs = (id: number, lessonId: string) => {
    const stage = getLessonStage(id);
    const card = tweakCard(lessonId, id);
    return card.options.map((_, i) => tweakReadings(stage, card, tweakBoard(stage, card, i)));
  };
  it('8-1 箱の中を変えよう', () => {
    const r = rs(881, 'c8-ohm');
    expect(r.map((x) => x.readings.find((y) => y.label === 'OUT')?.text)).toEqual(['0.818 V', '2.88 V', '4.50 V', '6.19 V']);
    expect(r.every((x) => x.heat === 'ok')).toBe(true);
  });
  it('8-3 抵抗を変えよう', () => {
    const r = rs(886, 'c8-diode');
    expect(r.map((x) => x.readings.find((y) => y.label === '順向き')?.text)).toEqual(['0.873 V', '0.782 V', '0.708 V']);
    expect(r.map((x) => x.readings.find((y) => y.label === '逆向き')?.text)).toEqual(['9.00 V', '9.00 V', '9.00 V']);
    expect(r.every((x) => x.heat === 'ok')).toBe(true);
  });
});
