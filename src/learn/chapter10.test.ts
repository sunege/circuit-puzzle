// 第 10 章(T172): データ・単元の面・論理の値・波形(印の線)・atS の図・表。数値は Opus が確かめた実測。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/fixed';
import type { BoardState } from '../board/model';
import { createInitialSave } from '../game/progress';
import { nearestStepIndex } from '../judge/judge';
import { readProbe } from '../sim/probe';
import { evaluateBoard } from '../stages/evaluate';
import { stageMarkers } from '../stages/types';
import { allChapters, chaptersForWorld, getLesson, lessonNo, lessonsForStage, nextLessonId, parseChapter } from './chapters';
import { editParts, figureBoard, figureEvaluation, figureReadings } from './figure';
import { worldLearnTarget } from './progress';
import { getLessonStage } from './stages';
import type { CircuitFigure, LessonCard, LessonFigure, WaveFigure } from './types';
import { WAVE_POINTS, tweakWaveData, waveFigureData } from './wave';
import type { WaveData } from './wave';

type TweakCard = Extract<LessonCard, { kind: 'tweak' }>;

/** 題が title のカードの図(問いの図 → 答えの図の順) */
function figsOf(lessonId: string, title: string): LessonFigure[] {
  const out: LessonFigure[] = [];
  for (const c of getLesson(lessonId).cards) {
    if (c.title !== title) continue;
    if ((c.kind === 'text' || c.kind === 'choice' || c.kind === 'number') && c.figure) out.push(c.figure);
    if (c.kind === 'choice' && c.answerFigure) out.push(c.answerFigure);
  }
  return out;
}
function waveCard(lessonId: string, title: string, index = 0): WaveFigure {
  const f = figsOf(lessonId, title).filter((x): x is WaveFigure => x.kind === 'wave')[index];
  if (!f) throw new Error(`no wave ${title}`);
  return f;
}
function circuitCard(lessonId: string, title: string): CircuitFigure {
  const f = figsOf(lessonId, title).find((x): x is CircuitFigure => x.kind === 'circuit' && x.atS !== undefined);
  if (!f) throw new Error(`no circuit ${title}`);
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
const maxOf = (v: ArrayLike<number>): number => Math.max(...Array.from(v));
const ids = (n: number) => lessonsForStage(n).map((l) => l.id);

describe('第 10 章のデータ', () => {
  it('単元とカードの数', () => {
    const c10 = allChapters()[9]!;
    expect(c10.lessons.map((l) => l.id)).toEqual(['c10-bits', 'c10-diode', 'c10-transistor', 'c10-cmos', 'c10-gates', 'c10-nand', 'c10-latch', 'c10-adder']);
    expect(c10.lessons.map((l) => l.cards.length)).toEqual([10, 10, 10, 11, 11, 7, 8, 10]);
    expect(lessonNo('c10-gates')).toBe('10-5');
    expect(lessonNo('c10-latch')).toBe('10-7');
    expect(nextLessonId('c10-adder')).toBe('c11-deriv'); // 応用編へつながる
  });
  it('面との対応', () => {
    expect(ids(60)).toEqual(['c10-diode']);
    expect(ids(61)).toEqual(['c10-diode']);
    for (const n of [62, 63, 64]) expect(ids(n)).toEqual(['c10-transistor']);
    for (const n of [65, 66, 67]) expect(ids(n)).toEqual(['c10-cmos']);
    expect(ids(68)).toEqual(['c10-gates', 'c10-nand']);
    expect(ids(69)).toEqual(['c10-latch']);
    expect(ids(70)).toEqual(['c10-gates', 'c10-adder']);
    expect(ids(71)).toEqual(['c10-gates', 'c10-adder']);
    expect(getLesson('c10-bits').stages).toEqual([]);
    expect(chaptersForWorld(8).map((c) => c.id)).toEqual([10]);
    expect(worldLearnTarget(chaptersForWorld(8), createInitialSave()).id).toBe(10);
  });
});

describe('第 10 章の単元の面', () => {
  const run = (id: number, edit?: (b: BoardState) => BoardState) => {
    const stage = getLessonStage(id);
    const full = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
    return evaluateBoard(stage, edit ? edit(full) : full);
  };
  const setPart = (part: string, v: number) => (b: BoardState): BoardState => editParts(b, [], { [part]: v });
  const without = (part: string) => (b: BoardState): BoardState => editParts(b, [part]);
  const wrong = (id: number, edit: (b: BoardState) => BoardState) => {
    const ev = run(id, edit);
    expect(ev.issues, `${id}`).toEqual([]);
    expect(ev.judge?.passed, `${id}`).toBe(false);
  };
  it('想定解が合格する', () => {
    for (let id = 890; id <= 899; id++) {
      const ev = run(id);
      expect(getLessonStage(id).judge.type, `${id}`).toBe('logic');
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.burned, `${id}`).toHaveLength(0);
      expect(ev.hot, `${id}`).toHaveLength(0);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
  it('固定部品だけの盤は不合格', () => {
    for (let id = 890; id <= 899; id++) {
      const stage = getLessonStage(id);
      const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, { ...stage.reference, parts: [], wires: [] }, stage.fixedWires));
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.judge?.passed, `${id}`).toBe(false);
    }
  });
  it('間違いの盤は不合格、1 kΩ は合格', () => {
    wrong(890, setPart('p1', 100000));
    wrong(890, setPart('p1', 1000000));
    wrong(892, setPart('p4', 100000));
    wrong(893, setPart('r2', 2200000));
    wrong(896, without('p2'));
    wrong(898, without('p1'));
    wrong(899, without('p2'));
    expect(run(890, setPart('p1', 1000)).judge?.passed).toBe(true);
  });
});

describe('論理の値(想定解)', () => {
  /** 行ごとの、各測定点の電圧(atS に最も近いステップ) */
  const volts = (id: number): number[][] => {
    const stage = getLessonStage(id);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires));
    const sim = ev.sim!;
    const series = ev.probes.map((p) => readProbe(sim, p));
    return stage.judge.type === 'logic' ? stage.judge.rows.map((r) => series.map((s) => s[nearestStepIndex(sim.times, r.atS)] ?? 0)) : [];
  };
  const col = (id: number, k = 0): number[] => volts(id).map((r) => r[k]!);
  const near = (got: number[], want: number[], digits = 2) => {
    expect(got).toHaveLength(want.length);
    want.forEach((w, i) => expect(got[i]!, `${i}`).toBeCloseTo(w, digits));
  };
  it('890〜899', () => {
    near(col(890), [4.55, 4.55, 0, 0]);
    near(col(891), [4.3, 4.3, 4.3, 4.3, 4.3, 4.3, 4.3, 0]);
    expect(col(892)[0]!).toBeCloseTo(4.78, 1);
    for (const v of col(892).slice(1)) expect(v).toBeCloseTo(0.7, 1);
    near(col(893), [0.2, 0.2, 0.2, 4.89]);
    near(col(894), [0.4, 4.89, 4.89, 4.89]);
    near(col(895), [0, 0, 5, 5]);
    near(col(896), [0, 0, 0, 5]);
    near(col(897), [5, 5, 5, 0]);
    near(col(898, 0), [5, 5, 0, 0]);
    near(col(898, 1), [0, 0, 5, 5]);
    near(col(899, 0), [0, 5, 5, 0]);
    near(col(899, 1), [5, 0, 0, 0]);
  });
});

describe('waveFigureData(第 10 章)', () => {
  it('10-1 0 と 1 で考える(印 A)', () => {
    const d = dataOf(waveCard('c10-bits', '0 と 1 で考える'));
    expect(d.lines[0]!.kind).toBe('voltage');
    expect(d.lines[0]!.values).toHaveLength(WAVE_POINTS);
    expect(at(d, 'A', 0.25)).toBeCloseTo(5, 2);
    expect(at(d, 'A', 1.25)).toBeCloseTo(0, 2);
  });
  it('10-1 1 MΩ では?', () => {
    const d = dataOf(waveCard('c10-bits', '1 MΩ では?'));
    expect(maxOf(lineOf(d, 'OUT'))).toBeCloseTo(0.455, 2);
    expect(at(d, 'OUT', 1.25)).toBeCloseTo(0, 2);
  });
  it('10-1 表は時間に並んでいる', () => {
    const d = dataOf(waveCard('c10-bits', '表は時間に並んでいる'));
    expect([0.25, 0.75, 1.25, 1.75].map((t) => at(d, 'B', t))).toEqual([5, 0, 5, 0].map((v) => expect.closeTo(v, 2)));
  });
  it('10-2 OR の真理値表', () => {
    const d = dataOf(waveCard('c10-diode', 'OR の真理値表'));
    expect(at(d, 'OUT', 0.25)).toBeCloseTo(4.3, 2);
    expect(at(d, 'OUT', 1.95)).toBeCloseTo(0, 2);
  });
  it('10-3 逆にする(NOT)', () => {
    const d = dataOf(waveCard('c10-transistor', '逆にする(NOT)'));
    expect(at(d, 'OUT', 0.25)).toBeCloseTo(0.2, 2);
    expect(at(d, 'OUT', 1.25)).toBeCloseTo(4.89, 2);
  });
  it('10-3 A だけ 1 なら?', () => {
    const fs = figsOf('c10-transistor', 'A だけ 1 なら?');
    const d = dataOf(fs[fs.length - 1] as WaveFigure);
    expect(at(d, 'OUT', 0.75)).toBeCloseTo(4.89, 2);
  });
  it('10-4 N だけでは', () => {
    expect(maxOf(lineOf(dataOf(waveCard('c10-cmos', 'N だけでは')), 'OUT'))).toBeLessThan(0.01);
  });
  it('10-6 入力をまとめると NOT', () => {
    const d = dataOf(waveCard('c10-nand', '入力をまとめると NOT'));
    expect(at(d, 'Ā', 0.25)).toBeCloseTo(0, 2);
    expect(at(d, 'Ā', 1.25)).toBeCloseTo(5, 2);
  });
  it('10-7 R を押すと?', () => {
    const fs = figsOf('c10-latch', 'R を押すと?');
    const d = dataOf(fs[fs.length - 1] as WaveFigure);
    expect([0.1, 0.45, 1.25, 1.45].map((t) => at(d, 'Q', t))).toEqual([0, 5, 5, 0].map((v) => expect.closeTo(v, 2)));
    expect(at(d, 'Q̄', 0.1)).toBeCloseTo(5, 2);
    expect(at(d, 'Q̄', 1.45)).toBeCloseTo(5, 2);
  });
  it('10-7 波形で見る', () => {
    const d = dataOf(waveCard('c10-latch', '波形で見る'));
    expect(at(d, 'S', 0.45)).toBeCloseTo(5, 2);
    expect(at(d, 'S', 0.75)).toBeCloseTo(0, 2);
    expect(at(d, 'R', 1.45)).toBeCloseTo(5, 2);
  });
  it('10-8 グラフで見る', () => {
    const d = dataOf(waveCard('c10-adder', 'グラフで見る'));
    expect(at(d, 'C', 0.25)).toBeCloseTo(5, 2);
    expect(at(d, 'C', 0.75)).toBeCloseTo(0, 2);
    expect(at(d, 'S', 0.25)).toBeCloseTo(0, 2);
    expect(at(d, 'S', 0.75)).toBeCloseTo(5, 2);
    expect(at(d, 'S', 1.75)).toBeCloseTo(0, 2);
  });
  it('測定点の OUT と印の OUT は同じ値', () => {
    const fig = waveCard('c10-bits', '0 と 1 で考える');
    const stage = getLessonStage(fig.stage);
    const a = waveFigureData(stage, { ...fig, probes: ['OUT'] });
    const b = waveFigureData(stage, { ...fig, probes: undefined });
    expect(stage.probes.some((p) => p.label === 'OUT')).toBe(true);
    expect(Array.from(a.lines[0]!.values)).toEqual(Array.from(lineOf(b, 'OUT')));
  });
});

describe('atS の図(第 10 章)', () => {
  const volt = (fig: CircuitFigure, label: string): number => {
    const stage = getLessonStage(fig.stage);
    const ev = figureEvaluation(stage, fig);
    const m = stageMarkers(stage).find((q) => q.label === label)!;
    const node = ev.pointNodes![`${m.x},${m.y}`]!;
    const sim = ev.sim!;
    return readProbe(sim, { kind: 'voltage', node })[nearestStepIndex(sim.times, fig.atS!)] ?? 0;
  };
  it('10-2 どれかで 1(OR)', () => {
    const f = circuitCard('c10-diode', 'どれかで 1(OR)');
    expect(volt(f, 'OUT')).toBeCloseTo(4.3, 2);
    expect(volt(f, 'B')).toBeCloseTo(5, 2);
    expect(volt(f, 'A')).toBeCloseTo(0, 2);
    expect(volt(f, 'C')).toBeCloseTo(0, 2);
  });
  it('10-2 ぜんぶで 1(AND)', () => {
    expect(volt(circuitCard('c10-diode', 'ぜんぶで 1(AND)'), 'OUT')).toBeCloseTo(0.71, 1);
  });
  it('10-4 P を上に(CMOS)', () => {
    expect(volt(circuitCard('c10-cmos', 'P を上に(CMOS)'), 'OUT')).toBeCloseTo(5, 2);
  });
  it('10-4 CMOS の NOR', () => {
    expect(volt(circuitCard('c10-cmos', 'CMOS の NOR'), 'OUT')).toBeCloseTo(5, 2);
  });
  it('10-7 はなしても Q は 1', () => {
    const f = circuitCard('c10-latch', 'はなしても Q は 1');
    expect(volt(f, 'Q')).toBeCloseTo(5, 2);
    expect(volt(f, 'Q̄')).toBeCloseTo(0, 2);
  });
});

describe('tweakWaveData(第 10 章)', () => {
  const at0 = (d: WaveData, i: number, t: number): number => d.lines[i]!.values[idxOf(d, t)]!;
  it('10-1 抵抗を変えよう', () => {
    const d = tweakWaveData(getLessonStage(890), tweakCard('c10-bits', 890));
    expect(d.lines.map((l) => l.label)).toEqual(['10 kΩ', '100 kΩ', '1 MΩ']);
    [4.55, 2.5, 0.455].forEach((v, i) => expect(at0(d, i, 0.25)).toBeCloseTo(v, 2));
  });
  it('10-2 引き上げを変えよう', () => {
    const d = tweakWaveData(getLessonStage(892), tweakCard('c10-diode', 892));
    expect(d.lines.map((l) => l.label)).toEqual(['4.7 kΩ', '100 kΩ']);
    [4.78, 2.5].forEach((v, i) => expect(at0(d, i, 0.1)).toBeCloseTo(v, 2));
  });
  it('10-3 ベースの抵抗を変えよう', () => {
    const d = tweakWaveData(getLessonStage(893), tweakCard('c10-transistor', 893));
    expect(d.lines.map((l) => l.label)).toEqual(['22 kΩ', '220 kΩ', '2.2 MΩ']);
    [0.2, 0.69, 4.47].forEach((v, i) => expect(at0(d, i, 0.75)).toBeCloseTo(v, 1));
  });
});

describe('表・atS・印の線の検証(T172)', () => {
  const base = () => JSON.parse(JSON.stringify(allChapters()[0])) as { lessons: { cards: unknown[]; [k: string]: unknown }[] };
  const withCards = (cards: unknown[]) => {
    const c = base();
    c.lessons = [{ ...c.lessons[0]!, cards }];
    return c;
  };
  const table = (over: Record<string, unknown> = {}) => ({ kind: 'table', head: ['A', 'B', 'OUT'], rows: [['1', '1', '1'], ['0', '1', '0']], inputs: 2, hl: [0], caption: 'c', ...over });
  const asBlock = (t: unknown) => withCards([{ kind: 'text', title: 't', body: ['x', t] }]);
  const asFigure = (t: unknown) => withCards([{ kind: 'text', title: 't', body: ['x'], figure: t }]);
  const okInvalid = (t: unknown, ok: boolean) => {
    for (const make of [asBlock, asFigure]) {
      if (ok) expect(() => parseChapter(make(t))).not.toThrow();
      else expect(() => parseChapter(make(t))).toThrow('単元の定義が不正です');
    }
  };
  it('表', () => {
    okInvalid(table(), true);
    okInvalid(table({ inputs: undefined, hl: undefined, caption: undefined }), true);
    okInvalid(table({ rows: [['1', '1']] }), false);
    okInvalid(table({ rows: Array.from({ length: 9 }, () => ['1', '1', '1']) }), false);
    okInvalid(table({ rows: Array.from({ length: 8 }, () => ['1', '1', '1']) }), true);
    okInvalid(table({ inputs: 0 }), false);
    okInvalid(table({ inputs: 3 }), false);
    okInvalid(table({ hl: [2] }), false);
    okInvalid(table({ hl: [0, 0] }), false);
    okInvalid(table({ head: [], rows: [[]] }), false);
    okInvalid(table({ rows: [['1', '1', '12345678901']] }), false);
  });
  it('atS', () => {
    const fig = (over: Record<string, unknown>) => ({ kind: 'circuit', stage: 890, show: 'reference', readings: true, ...over });
    expect(() => parseChapter(asFigure(fig({ atS: 0.25 })))).not.toThrow();
    expect(() => parseChapter(asFigure(fig({ atS: -0.1 })))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(asFigure(fig({ atS: getLessonStage(890).durationS + 0.1 })))).toThrow('単元の定義が不正です');
    expect(() => parseChapter(asFigure(fig({ atS: 0.25, readings: undefined })))).toThrow('atS は readings・currents・potential・flow と一緒に使います');
  });
  it('figureReadings の atS', () => {
    const stage = getLessonStage(890);
    const fig: CircuitFigure = { kind: 'circuit', stage: 890, show: 'reference', readings: true };
    const text = (atS?: number) => figureReadings(stage, figureBoard(stage, fig), figureEvaluation(stage, fig), atS).map((r) => `${r.label} ${r.text}`);
    expect(text(0.25)).toEqual(['OUT 4.55 V']);
    expect(text(1.25)).toEqual(['OUT 0 V']);
    expect(text()).toEqual(['OUT 4.55 V']);
  });
  it('印の線の名前', () => {
    const fig = (probes: string[]) => ({ kind: 'wave', stage: 890, show: 'reference', probes });
    expect(() => parseChapter(asFigure(fig(['A', 'OUT'])))).not.toThrow();
    expect(() => parseChapter(asFigure(fig(['Z'])))).toThrow('単元の定義が不正です');
  });
});

describe('10-5 論理ゲートの記号', () => {
  const GATES: [number, string][] = [[815, 'gateAnd'], [816, 'gateOr'], [817, 'gateNot'], [818, 'gateNand'], [819, 'gateNor'], [838, 'gateXor']];
  const run = (id: number, type?: string) => {
    const stage = getLessonStage(id);
    const full = withFixedParts(stage.fixedParts, stage.reference, stage.fixedWires);
    const parts = type ? full.parts.map((p) => (p.id === 'p1' ? { ...p, type: type as typeof p.type } : p)) : full.parts;
    return evaluateBoard(stage, { ...full, parts });
  };
  it('想定解が合格する', () => {
    for (const [id, type] of GATES) {
      const ev = run(id);
      expect(getLessonStage(id).reference.parts[0]!.type, `${id}`).toBe(type);
      expect(ev.issues, `${id}`).toEqual([]);
      expect(ev.judge?.passed, `${id}`).toBe(true);
    }
  });
  it('838 は OR・NOR・何も置かないと不合格', () => {
    for (const t of ['gateOr', 'gateNor']) expect(run(838, t).judge?.passed, t).toBe(false);
    const stage = getLessonStage(838);
    const empty = withFixedParts(stage.fixedParts, { parts: [], wires: [] }, stage.fixedWires);
    expect(evaluateBoard(stage, empty).judge?.passed).toBe(false);
  });
  it('atS の図の OUT', () => {
    const volt = (title: string): number => {
      const fig = circuitCard('c10-gates', title);
      const stage = getLessonStage(fig.stage);
      const ev = figureEvaluation(stage, fig);
      const m = stageMarkers(stage).find((q) => q.label === 'OUT')!;
      const sim = ev.sim!;
      return readProbe(sim, { kind: 'voltage', node: ev.pointNodes![`${m.x},${m.y}`]! })[nearestStepIndex(sim.times, fig.atS!)] ?? 0;
    };
    const got = ['AND(両方 1 で 1)', 'OR(どちらかで 1)', 'NOT(逆にする)', 'NAND(AND の逆)', 'NOR(OR の逆)', 'XOR(ちがうときに 1)'].map(volt);
    [5, 5, 5, 0, 5, 5].forEach((v, i) => expect(got[i], `${i}`).toBeCloseTo(v, 2));
  });
});
