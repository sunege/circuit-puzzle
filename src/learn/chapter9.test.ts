// 第 9 章(T170): データ・単元の面・波形(fromS を含む)。数値は Opus が確かめた実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { evaluateBoard } from '../stages/evaluate';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId } from './chapters';
import { editParts } from './figure';
import { worldLearnTarget } from './progress';
import { getLessonStage } from './stages';
import type { LessonCard, WaveFigure } from './types';
import { WAVE_POINTS, tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

/** 題が title のカードの波形の図(問いの図 → 答えの図の順) */
function waveFigs(lessonId: string, title: string): WaveFigure[] {
  const out: WaveFigure[] = [];
  for (const c of getLesson(lessonId).cards) {
    if (c.title !== title) continue;
    if ((c.kind === 'text' || c.kind === 'choice' || c.kind === 'number') && c.figure?.kind === 'wave') out.push(c.figure);
    if (c.kind === 'choice' && c.answerFigure?.kind === 'wave') out.push(c.answerFigure);
  }
  return out;
}
function waveCard(lessonId: string, title: string, index = 0): WaveFigure {
  const f = waveFigs(lessonId, title)[index];
  if (!f) throw new Error(`no wave ${title}`);
  return f;
}
function tweakCard(lessonId: string, stage: number): TweakCard {
  const c = getLesson(lessonId).cards.find((x): x is TweakCard => x.kind === 'tweak' && x.stage === stage);
  if (!c) throw new Error('no tweak');
  return c;
}
const dataOf = (f: WaveFigure): WaveData => waveFigureData(getLessonStage(f.stage), f);
const idxOf = (d: WaveData, t: number): number => Math.min(WAVE_POINTS - 1, Math.max(0, Math.round(((t - d.startS) / (d.durationS - d.startS)) * (WAVE_POINTS - 1))));
const lineOf = (d: WaveData, label: string): Float64Array => {
  const l = d.lines.find((x) => x.label === label);
  if (!l) throw new Error(`no line ${label}`);
  return l.values;
};
const at = (d: WaveData, label: string, t: number): number => lineOf(d, label)[idxOf(d, t)]!;
/** from〜to の点(省くと startS〜durationS) */
const range = (d: WaveData, label: string, from = d.startS, to = d.durationS): Float64Array => lineOf(d, label).slice(idxOf(d, from), idxOf(d, to) + 1);
const maxOf = (v: ArrayLike<number>): number => Math.max(...Array.from(v));
const minOf = (v: ArrayLike<number>): number => Math.min(...Array.from(v));
const half = (v: ArrayLike<number>): number => (maxOf(v) - minOf(v)) / 2; // 揺れの大きさ
const mid = (v: ArrayLike<number>): number => (maxOf(v) + minOf(v)) / 2;
const ids = (n: number) => lessonsForStage(n).map((l) => l.id);

describe('第 9 章のデータ', () => {
  it('単元とカードの数', () => {
    const c9 = allChapters()[8]!;
    expect(c9.lessons.map((l) => l.id)).toEqual(['c9-bias', 'c9-follower', 'c9-couple', 'c9-bypass', 'c9-twostage', 'c9-pushpull', 'c9-diff', 'c9-power']);
    expect(c9.lessons.map((l) => l.cards.length)).toEqual([11, 9, 9, 10, 8, 14, 9, 8]);
    expect(lessonNo('c9-pushpull')).toBe('9-6');
    expect(nextLessonId('c9-power')).toBe('c10-bits');
  });
  it('面との対応', () => {
    expect(ids(50)).toEqual(['c9-bias']);
    expect(ids(51)).toEqual(['c9-follower']);
    expect(ids(52)).toEqual(['c9-couple']);
    expect(ids(53)).toEqual(['c9-bypass']);
    expect(ids(54)).toEqual(['c9-twostage']);
    expect(ids(55)).toEqual(['c9-pushpull']);
    expect(ids(56)).toEqual(['c9-pushpull']);
    expect(ids(57)).toEqual(['c9-diff']);
    expect(ids(58)).toEqual(['c9-power']);
    expect(chaptersForWorld(7).map((c) => c.id)).toEqual([9]);
    expect(worldLearnTarget(chaptersForWorld(7), createInitialSave()).id).toBe(9);
  });
});

describe('第 9 章の単元の面', () => {
  const run = (id: number, edit?: (b: BoardState) => BoardState) => {
    const stage = getLessonStage(id);
    const full = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
    return evaluateBoard(stage, edit ? edit(full) : full);
  };
  const setPart = (part: string, v: number) => (b: BoardState): BoardState => editParts(b, [], { [part]: v });
  const wrong = (id: number, edit: (b: BoardState) => BoardState) => {
    const ev = run(id, edit);
    expect(ev.issues, `${id}`).toEqual([]);
    expect(ev.judge?.passed, `${id}`).toBe(false);
  };
  it('想定解が合格する', () => {
    for (let id = 870; id <= 879; id++) {
      const ev = run(id);
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
  it('固定部品だけの盤は不合格', () => {
    for (let id = 870; id <= 879; id++) {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, { ...stage.reference, parts: [], wires: [] }, stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.judge?.passed, `${id}`).toBe(false);
    }
  });
  it('間違いの盤は不合格', () => {
    wrong(870, setPart('p2', 2200));
    wrong(872, setPart('p2', 0.000001));
    wrong(872, setPart('p2', 0.0001));
    wrong(873, setPart('p1', 0.0001));
    wrong(874, setPart('p1', 0.000001));
    wrong(878, setPart('p1', 4700));
    wrong(878, setPart('p1', 22000));
  });
});

describe('waveFigureData(第 9 章)', () => {
  it('9-1 真ん中が 0 V の信号', () => {
    const d = dataOf(waveCard('c9-bias', '真ん中が 0 V の信号'));
    expect(minOf(d.lines[0]!.values)).toBeGreaterThan(8.99);
  });
  it('9-1 1.55 V に乗った揺れ', () => {
    const d = dataOf(waveCard('c9-bias', '1.55 V に乗った揺れ'));
    expect(d.startS).toBe(0);
    expect(maxOf(range(d, 'ベース', 0.5, 1))).toBeCloseTo(1.73, 2);
    expect(minOf(range(d, 'ベース', 0.5, 1))).toBeCloseTo(1.37, 2);
    expect(mid(range(d, 'エミッタ', 0.5, 1))).toBeCloseTo(0.85, 2);
  });
  it('9-1 OUT は 5 V を真ん中に', () => {
    const d = dataOf(waveCard('c9-bias', 'OUT は 5 V を真ん中に'));
    expect(minOf(range(d, 'OUT', 0.5, 1))).toBeCloseTo(4.19, 2);
    expect(maxOf(range(d, 'OUT', 0.5, 1))).toBeCloseTo(5.88, 2);
  });
  it('9-1 2.2 kΩ では?', () => {
    const d = dataOf(waveCard('c9-bias', '2.2 kΩ では?'));
    expect(minOf(range(d, 'ベース', 0.5, 1))).toBeCloseTo(0.66, 1);
    expect(maxOf(range(d, 'ベース', 0.5, 1))).toBeCloseTo(0.97, 1);
  });
  it('9-2 0.7 V 下でついていく', () => {
    const d = dataOf(waveCard('c9-follower', '0.7 V 下でついていく'));
    expect(at(d, 'OUT', 0.125)).toBeCloseTo(5.73, 2);
    expect(at(d, 'OUT', 0.375)).toBeCloseTo(2.09, 2);
  });
  it('9-2 220 Ω では?', () => {
    const d = dataOf(waveCard('c9-follower', '220 Ω では?'));
    expect(minOf(lineOf(d, 'ベース'))).toBeCloseTo(2.29, 1);
    expect(maxOf(lineOf(d, 'ベース'))).toBeCloseTo(5.05, 1);
  });
  it('9-3 0 V を真ん中に(fromS 1)', () => {
    const f = waveCard('c9-couple', '0 V を真ん中に');
    const d = dataOf(f);
    expect(d.startS).toBe(1);
    expect(d.times[0]).toBeCloseTo(1);
    expect(maxOf(lineOf(d, 'OUT'))).toBeCloseTo(0.57, 1);
    expect(minOf(lineOf(d, 'OUT'))).toBeCloseTo(-0.57, 1);
    expect(mid(lineOf(d, 'コレクタ'))).toBeCloseTo(5.0, 1);
    // fromS を省いた同じ図と同じ時刻の値がほぼ同じ
    const { fromS: _omit, ...rest } = f;
    const e = dataOf({ ...rest });
    expect(e.startS).toBe(0);
    expect(at(d, 'OUT', 1.5)).toBeCloseTo(at(e, 'OUT', 1.5), 2);
  });
  it('9-3 1 kΩ をつなぐと?', () => {
    const d = dataOf(waveCard('c9-couple', '1 kΩ をつなぐと?'));
    expect(half(lineOf(d, 'OUT'))).toBeCloseTo(0.14, 1);
  });
  it('9-4 220 Ω にすると?', () => {
    const d = dataOf(waveCard('c9-bypass', '220 Ω にすると?'));
    expect(maxOf(lineOf(d, 'コレクタ'))).toBeLessThan(0.9);
  });
  it('9-4 直流には 1 kΩ、揺れには 220 Ω・OUT で見ると・落ち着くまで', () => {
    const a = dataOf(waveCard('c9-bypass', '直流には 1 kΩ、揺れには 220 Ω'));
    expect(a.startS).toBe(2);
    expect(mid(lineOf(a, 'コレクタ'))).toBeCloseTo(5.2, 1);
    expect(half(lineOf(a, 'コレクタ'))).toBeCloseTo(0.63, 1);
    const b = dataOf(waveCard('c9-bypass', 'OUT で見ると'));
    expect(half(lineOf(b, 'OUT'))).toBeCloseTo(0.6, 1);
    const c = dataOf(waveCard('c9-bypass', '落ち着くまで'));
    expect(c.startS).toBe(0);
    expect(at(c, 'コレクタ', 0.2)).toBeLessThan(1.0);
  });
  it('9-5 OUT で見ると・上下は?', () => {
    expect(half(lineOf(dataOf(waveCard('c9-twostage', 'OUT で見ると')), 'OUT'))).toBeCloseTo(1.07, 1);
    const q = dataOf(waveCard('c9-twostage', '上下は?', 0));
    expect(at(q, '入力', 2.025)).toBeCloseTo(0.01, 3);
    const a = dataOf(waveCard('c9-twostage', '上下は?', 1));
    expect(at(a, 'OUT', 2.025)).toBeGreaterThan(0.3);
  });
  it('9-6 入力が 0 V で光る', () => {
    const d = dataOf(waveCard('c9-pushpull', '入力が 0 V で光る'));
    expect(at(d, 'OUT', 0.25)).toBeCloseTo(0, 2);
    expect(at(d, 'OUT', 0.75)).toBeCloseTo(8.79, 2);
  });
  it('9-6 片方だけだと・0 V のあたりは?', () => {
    const a = dataOf(waveCard('c9-pushpull', '片方だけだと'));
    expect(minOf(lineOf(a, 'OUT'))).toBeGreaterThan(-0.01);
    expect(maxOf(lineOf(a, 'OUT'))).toBeCloseTo(2.3, 2);
    const b = dataOf(waveCard('c9-pushpull', '0 V のあたりは?'));
    expect(maxOf(lineOf(b, 'OUT'))).toBeCloseTo(2.3, 2);
    expect(minOf(lineOf(b, 'OUT'))).toBeCloseTo(-2.3, 2);
    const vin = lineOf(b, '入力');
    const vout = lineOf(b, 'OUT');
    let n = 0;
    vin.forEach((v, i) => {
      if (Math.abs(v) < 0.6) {
        n++;
        expect(Math.abs(vout[i]!)).toBeLessThan(0.01);
      }
    });
    expect(n).toBeGreaterThan(0);
  });
  it('9-6 いつも 0.7 V ずつ・ひずみが消えた', () => {
    const a = dataOf(waveCard('c9-pushpull', 'いつも 0.7 V ずつ'));
    expect(at(a, 'NPN のベース', 0.125) - at(a, '入力', 0.125)).toBeCloseTo(0.7, 1);
    expect(at(a, '入力', 0.375) - at(a, 'PNP のベース', 0.375)).toBeCloseTo(0.7, 1);
    const b = dataOf(waveCard('c9-pushpull', 'ひずみが消えた'));
    expect(maxOf(lineOf(b, 'OUT'))).toBeCloseTo(2.99, 2);
    expect(minOf(lineOf(b, 'OUT'))).toBeCloseTo(-2.99, 2);
  });
  it('9-7 OUT で見ると', () => {
    const d = dataOf(waveCard('c9-diff', 'OUT で見ると'));
    expect(d.startS).toBe(1);
    expect(half(lineOf(d, 'OUT'))).toBeCloseTo(0.62, 1);
  });
  it('9-8 OUT で見ると', () => {
    const d = dataOf(waveCard('c9-power', 'OUT で見ると'));
    expect(d.startS).toBe(2);
    expect(half(lineOf(d, 'OUT'))).toBeCloseTo(0.6, 1);
    expect(half(lineOf(d, '入力'))).toBeCloseTo(0.1, 1);
  });
});

describe('tweakWaveData(第 9 章)', () => {
  it('9-1 下の抵抗を変えよう', () => {
    const c = tweakCard('c9-bias', 870);
    const d = tweakWaveData(getLessonStage(870), c);
    expect(d.lines.map((l) => l.label)).toEqual(['2.2 kΩ', '4.7 kΩ', '10 kΩ']);
    const r = (i: number) => d.lines[i]!.values.slice(idxOf(d, 0.5), idxOf(d, 1) + 1);
    expect(maxOf(r(0))).toBeCloseTo(9.0, 2);
    expect(minOf(r(0))).toBeCloseTo(7.75, 2);
    expect(minOf(r(1))).toBeCloseTo(4.19, 2);
    expect(minOf(r(2))).toBeCloseTo(1.77, 2);
    expect(maxOf(r(2))).toBeCloseTo(2.16, 2);
  });
  it('9-2 負荷を変えよう', () => {
    const d = tweakWaveData(getLessonStage(871), tweakCard('c9-follower', 871));
    expect(d.lines.map((l) => l.label)).toEqual(['220 Ω', '1 kΩ', '10 kΩ']);
    [1.38, 1.82, 1.98].forEach((v, i) => expect(half(d.lines[i]!.values)).toBeCloseTo(v, 2));
  });
  it('9-3 出口のコンデンサを変えよう', () => {
    const d = tweakWaveData(getLessonStage(872), tweakCard('c9-couple', 872));
    const r = (i: number) => d.lines[i]!.values.slice(idxOf(d, 1), idxOf(d, 2) + 1);
    expect(half(r(0))).toBeCloseTo(0.38, 1);
    expect(half(r(1))).toBeCloseTo(0.57, 1);
    expect(minOf(r(2))).toBeGreaterThan(0.3);
  });
  it('9-4 近道のコンデンサを変えよう(fromS 2)', () => {
    const c = tweakCard('c9-bypass', 873);
    const d = tweakWaveData(getLessonStage(873), c);
    expect(d.startS).toBe(2);
    expect(d.lines.map((l) => l.label)).toEqual(['なし', '100 µF', '1000 µF']);
    const h = [0.14, 0.47, 0.63];
    h.forEach((v, i) => expect(half(d.lines[i]!.values)).toBeCloseTo(v, 1));
    expect(half(d.lines[0]!.values)).toBeLessThan(half(d.lines[1]!.values));
    expect(half(d.lines[1]!.values)).toBeLessThan(half(d.lines[2]!.values));
  });
  it('9-7 まとめた先を変えよう(fromS 1)', () => {
    const d = tweakWaveData(getLessonStage(878), tweakCard('c9-diff', 878));
    expect(d.startS).toBe(1);
    expect(d.lines.map((l) => l.label)).toEqual(['4.7 kΩ', '10 kΩ', '22 kΩ']);
    const h = [0.65, 0.62, 0.6];
    h.forEach((v, i) => expect(half(d.lines[i]!.values)).toBeCloseTo(v, 1));
    expect(half(d.lines[0]!.values)).toBeGreaterThan(half(d.lines[1]!.values));
    expect(half(d.lines[1]!.values)).toBeGreaterThan(half(d.lines[2]!.values));
  });
});
