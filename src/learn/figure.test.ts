import { describe, expect, it } from 'vitest';
import { allChapters, getLesson } from './chapters';
import { figureBoard, figureDrawBoard, figureEvaluation, figureNeedsEvaluation, figureReadings, figureSwitchAt } from './figure';
import { getStage } from '../stages';
import { getLessonStage } from './stages';
import type { CircuitFigure, LessonCard, LessonFigure } from './types';

function circuitOf(lessonId: string, title: string): CircuitFigure {
  const c = getLesson(lessonId).cards.find((x) => x.title === title);
  const f = c && 'figure' in c ? c.figure : undefined;
  if (f?.kind !== 'circuit') throw new Error(`no circuit figure ${title}`);
  return f;
}

function lines(fig: CircuitFigure): string[] {
  const stage = getLessonStage(fig.stage);
  return figureReadings(stage, figureBoard(stage, fig), figureEvaluation(stage, fig)).map((r) => `${r.label} ${r.text}`);
}

describe('figureReadings(第 3 章)', () => {
  it('ダイオード', () => {
    const a = lines(circuitOf('c3-diode', '向きがそろうと流れる'));
    expect(a.join(' ')).toContain('4.26 V');
    expect(a.join(' ')).toContain('4.26 mA');
    const stage = getLessonStage(823);
    const fig = circuitOf('c3-diode', '逆向きは通さない');
    const rs = figureReadings(stage, figureBoard(stage, fig), figureEvaluation(stage, fig));
    expect(rs.length).toBeGreaterThan(0);
  });
});

describe('figureReadings', () => {
  it('1-4 色で見る高さ', () => {
    expect(lines(circuitOf('c1-series', '色で見る高さ'))).toEqual(['電流 3.00 mA', '真ん中 6.00 V']);
  });
  it('1-8 抵抗ごとに下がる', () => {
    expect(lines(circuitOf('c1-tester', '抵抗ごとに下がる'))).toEqual(['電流 3.00 mA', 'OUT1 6.00 V', 'OUT2 3.00 V']);
  });
  it('1-7 何が起きた?(100 Ω)', () => {
    expect(lines(circuitOf('c1-power', '何が起きた?'))).toContain('電流 89.9 mA');
  });
  it('付け先: 電流は電流計、電圧は印', () => {
    const fig = circuitOf('c1-series', '色で見る高さ');
    const stage = getLessonStage(fig.stage);
    const rs = figureReadings(stage, figureBoard(stage, fig), figureEvaluation(stage, fig));
    expect(rs.map((r) => r.anchor)).toEqual([{ part: 'a1' }, { marker: 'OUT' }]);
  });
  it('メモ化', () => {
    const fig = circuitOf('c1-series', '色で見る高さ');
    const stage = getLessonStage(fig.stage);
    expect(figureEvaluation(stage, fig)).toBe(figureEvaluation(stage, fig));
  });
});

function figuresOf(card: LessonCard): LessonFigure[] {
  const out: LessonFigure[] = [];
  if ('figure' in card && card.figure) out.push(card.figure);
  if (card.kind === 'choice' && card.answerFigure) out.push(card.answerFigure);
  if (card.kind === 'choice') for (const o of card.options) if (o.figure) out.push(o.figure);
  return out;
}

describe('第 1 章の回路の図', () => {
  it('数値を重ねる図はすべて issues なし', () => {
    let n = 0;
    for (const lesson of allChapters().flatMap((c) => c.lessons)) {
      for (const card of lesson.cards) {
        for (const fig of figuresOf(card)) {
          if (fig.kind !== 'circuit' || !figureNeedsEvaluation(fig)) continue;
          const ev = figureEvaluation(getLessonStage(fig.stage), fig);
          expect(ev.issues, `${lesson.id} ${card.title}`).toEqual([]);
          expect(ev.sim?.short, `${lesson.id} ${card.title}`).toBeFalsy();
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe('figureBoard の hideValue', () => {
  it('記号を残して、値の文字だけ空にする', () => {
    const fig: CircuitFigure = { kind: 'circuit', stage: 839, show: 'reference', hideValue: ['p2'] };
    const board = figureBoard(getLessonStage(839), fig);
    expect(board.parts.find((p) => p.id === 'p2')?.label).toBe('');
    expect(board.parts.find((p) => p.id === 'p1')?.label).toBeUndefined();
  });
});

describe('figureDrawBoard の removeWires', () => {
  it('指定した固定の配線だけを外す(断線させた図)', () => {
    const fig: CircuitFigure = { kind: 'circuit', stage: 705, show: 'reference', removeWires: ['fw9'] };
    const ids = figureDrawBoard(getLessonStage(705), fig).wires.map((w) => w.id);
    expect(ids).not.toContain('fw9');
    expect(ids).toContain('fw4');
  });
});

describe('figureSwitchAt', () => {
  /** 図の部品 id の向き */
  const states = (stageId: number, ids: string[], extra: Partial<CircuitFigure>): unknown[] => {
    const stage = getStage(stageId);
    const fig: CircuitFigure = { kind: 'circuit', stage: stageId, show: 'reference', ...extra };
    const at = figureSwitchAt(stage, fig);
    return ids.map((id) => at?.(figureDrawBoard(stage, fig).parts.find((p) => p.id === id)!));
  };
  it('数値を重ねない図は undefined(開・a で描く)', () => {
    expect(states(38, ['p2'], {})).toEqual([undefined]);
  });
  it('部品の時刻(timing): atS の向き。省くと最後の時刻', () => {
    expect(states(38, ['p2', 'p3'], { flow: true, atS: 1.5 })).toEqual([{ closed: true }, { closed: false }]);
    expect(states(38, ['p2', 'p3'], { readings: true })).toEqual([{ closed: true }, { closed: true }]);
    expect(states(122, ['s1', 's2'], { flow: true, atS: 2.5 })).toEqual([{ to: 'b' }, { to: 'b' }]);
  });
  it('面の時刻(switchEvents)', () => {
    expect(states(5, ['p2'], { flow: true, atS: 0.5 })).toEqual([{ closed: false }]);
    expect(states(5, ['p2'], { flow: true, atS: 2 })).toEqual([{ closed: true }]);
  });
});
