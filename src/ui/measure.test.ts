import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { legacyLimitStage } from '../stages/kitFixture';
import { evaluateBoard } from '../stages/evaluate';
import { EMPTY_BOARD, setPartValue, withFixedParts } from '../board/model';
import { HEAD_BEFORE, boardWarningText, canMeasure, closeness, headParts, measureHeadParts, measureHints, measureOutcome, measureStatus, measureTrend, sweepProgress, trendKind } from './measure';
import type { Measurement } from './measure';

const refMeasurement = (id: number): Measurement => {
  const stage = getStage(id);
  const board = withFixedParts(stage.fixedParts, stage.reference);
  return { board, evaluation: evaluateBoard(stage, board) };
};

describe('measureStatus', () => {
  it('測っていなければ none、同じ盤面なら fresh、別の盤面なら stale', () => {
    const m = refMeasurement(2);
    expect(measureStatus(null, m.board)).toBe('none');
    expect(measureStatus(m, m.board)).toBe('fresh');
    expect(measureStatus(m, { ...m.board })).toBe('stale');
  });
});

describe('canMeasure / measureOutcome', () => {
  it('想定解は測れて合格', () => {
    for (const id of [2, 4, 9]) {
      const m = refMeasurement(id);
      expect(canMeasure(m.evaluation)).toBe(true);
      expect(measureOutcome(m.evaluation)).toBe('pass');
    }
  });
  it('検証エラー(固定部品だけで上限超え等)や評価なしは測れない', () => {
    expect(canMeasure(null)).toBe(false);
    const stage = legacyLimitStage(getStage(2));
    const over = { ...EMPTY_BOARD, parts: [...Array(30)].map((_, i) => ({ id: `r${i}`, type: 'resistor' as const, x: i, y: 0, rot: 0 as const, value: 1000 })) };
    expect(canMeasure(evaluateBoard(stage, withFixedParts(stage.fixedParts, over)))).toBe(false);
  });
  it('何も組んでいない盤面は合格にならない', () => {
    const stage = legacyLimitStage(getStage(2));
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, EMPTY_BOARD));
    if (canMeasure(ev)) expect(measureOutcome(ev)).not.toBe('pass');
  });
});

describe('headParts', () => {
  it('測定前は案内の文', () => {
    expect(headParts(legacyLimitStage(getStage(2)), null, 'none')).toEqual([{ text: HEAD_BEFORE, ok: null }]);
  });
  it('測定直後は誤差、盤が変わったあとは「前回:」が先頭に付く', () => {
    const stage = legacyLimitStage(getStage(2));
    const m = refMeasurement(2);
    const fresh = headParts(stage, m, 'fresh');
    expect(fresh).toHaveLength(1);
    expect(fresh[0].text).toMatch(/^誤差 \d+\.\d%$/);
    expect(fresh[0].ok).toBe(true);
    const stale = headParts(stage, m, 'stale');
    expect(stale[0]).toEqual({ text: '前回:', ok: null });
    expect(stale[1].text).toBe(fresh[0].text);
    expect(stale.every((p) => p.ok === null)).toBe(true);
  });
  it('ripple の面は平均とリップルの 2 項目', () => {
    const parts = measureHeadParts(legacyLimitStage(getStage(9)), refMeasurement(9));
    expect(parts).toHaveLength(2);
    expect(parts[0].text).toMatch(/^平均/);
    expect(parts[1].text).toMatch(/^リップル/);
    // 1 行に入りきらないときの短い表記(目標・上限を省き、✓/✗ は残す)
    expect(parts[0].short).toMatch(/^平均 [\d.]+ V[✓✗]$/);
    expect(parts[1].short).toMatch(/^リップル [\d.]+ V[✓✗]$/);
  });
});

describe('測定点が 2 つの面(T59)', () => {
  it('面 30(oscillation)は測定点ごとの項目', () => {
    const parts = measureHeadParts(getStage(30), refMeasurement(30));
    expect(parts).toHaveLength(2);
    expect(parts[0].text).toMatch(/^OUT1 [\d.]+ Hz・[\d.]+ V✓$/);
    expect(parts[1].text).toMatch(/^OUT2 [\d.]+ Hz・[\d.]+ V✓$/);
    expect(parts.map((p) => p.short)).toEqual(['OUT1✓', 'OUT2✓']);
  });
  it('面 4(waveform)は測定点ごとの誤差で、外れた側が ✗', () => {
    const parts = measureHeadParts(legacyLimitStage(getStage(4)), refMeasurement(4));
    expect(parts.map((p) => p.text.replace(/[\d.]+%/, 'N%'))).toEqual(['OUT1 誤差 N%✓', 'OUT2 誤差 N%✓']);
    expect(parts[0].short).toMatch(/^OUT1 [\d.]+%✓$/);
    // OUT2 だけ許容(5%)を超えた判定にすると、OUT2 だけ ✗
    const m = refMeasurement(4);
    if (!m.evaluation.judge) throw new Error('judge');
    const judge = { ...m.evaluation.judge, perProbe: [0.012, 0.12], error: 0.12, passed: false };
    const bad = measureHeadParts(legacyLimitStage(getStage(4)), { board: m.board, evaluation: { ...m.evaluation, judge } });
    expect(bad.map((p) => [p.text, p.ok])).toEqual([
      ['OUT1 誤差 1.2%✓', true],
      ['OUT2 誤差 12.0%✗', false],
    ]);
  });
});

describe('sweepProgress', () => {
  it('0〜1 に収める', () => {
    expect(sweepProgress(0, 1200)).toBe(0);
    expect(sweepProgress(600, 1200)).toBeCloseTo(0.5);
    expect(sweepProgress(5000, 1200)).toBe(1);
    expect(sweepProgress(-5, 1200)).toBe(0);
    expect(sweepProgress(10, 0)).toBe(1);
  });
});

describe('measureHints', () => {
  const measureWith = (id: number, changes: Record<string, number>): Measurement => {
    const stage = legacyLimitStage(getStage(id)); // 部品セットにない値に替えて測る
    let board = stage.reference;
    for (const [pid, v] of Object.entries(changes)) board = setPartValue(board, pid, v);
    const full = withFixedParts(stage.fixedParts, board);
    return { board: full, evaluation: evaluateBoard(stage, full) };
  };

  it('測定前・合格では出さない', () => {
    const stage = legacyLimitStage(getStage(2));
    expect(measureHints(stage, null, 'none')).toBeNull();
    expect(measureHints(stage, refMeasurement(2), 'fresh')).toBeNull();
  });

  it('外れた測定は手がかりを出し、前回(stale)なら dim', () => {
    const stage = legacyLimitStage(getStage(2));
    const m = measureWith(2, { p2: 1000, p3: 1000 });
    expect(measureHints(stage, m, 'fresh')).toEqual({ lines: ['出力が目標より平均 1.5 V 高い'], close: false, dim: false });
    expect(measureHints(stage, m, 'stale')?.dim).toBe(true);
  });

  it('惜しい測定は close', () => {
    const stage = legacyLimitStage(getStage(2));
    expect(measureHints(stage, measureWith(2, { p2: 22000 }), 'fresh')?.close).toBe(true);
  });
});

describe('boardWarningText(T44)', () => {
  const sim = (spark: { t: number; volts: number } | null): Parameters<typeof boardWarningText>[0]['sim'] =>
    ({ times: new Float64Array(1), voltages: [], currents: {}, short: null, spark, warnings: [] });
  const judged = (short: boolean): Parameters<typeof boardWarningText>[0]['judge'] =>
    ({ short } as unknown as Parameters<typeof boardWarningText>[0]['judge']);

  it('何もなければ null', () => {
    expect(boardWarningText({ sim: sim(null), judge: judged(false) })).toBeNull();
    expect(boardWarningText({ sim: null, judge: null })).toBeNull();
  });
  it('火花は kV で出す', () => {
    expect(boardWarningText({ sim: sim({ t: 0.5, volts: 1234 }), judge: judged(false) })).toBe('火花が飛びそうです(1.2 kV)');
    expect(boardWarningText({ sim: sim({ t: 0.5, volts: 8900 }), judge: judged(false) })).toBe('火花が飛びそうです(8.9 kV)');
  });
  it('ショートが優先', () => {
    expect(boardWarningText({ sim: sim({ t: 0.5, volts: 1234 }), judge: judged(true) })).toBe('ショートしています');
  });
});

describe('closeness / 近づいた判定(T68)', () => {
  const judgeOf = (m: Measurement) => {
    const j = m.evaluation.judge;
    if (!j) throw new Error('judge なし');
    return j;
  };
  it('waveform は error / tolerance、想定解は 1 以下', () => {
    const stage = legacyLimitStage(getStage(2));
    const j = judgeOf(refMeasurement(2));
    if (stage.judge.type !== 'waveform') throw new Error('waveform の面');
    expect(closeness(stage, j)).toBeCloseTo(j.error / stage.judge.tolerance, 10);
    expect(closeness(stage, j)).toBeLessThanOrEqual(1);
    expect(closeness(stage, { ...j, error: stage.judge.tolerance * 3 })).toBeCloseTo(3, 10);
  });
  it('ripple は誤差とリップルの大きいほう', () => {
    const stage = legacyLimitStage(getStage(9));
    const j = judgeOf(refMeasurement(9));
    if (stage.judge.type !== 'ripple') throw new Error('ripple の面');
    const { tolerance, rippleMaxV } = stage.judge;
    expect(closeness(stage, { ...j, error: tolerance * 0.5, ripple: rippleMaxV * 2 })).toBeCloseTo(2, 10);
    expect(closeness(stage, { ...j, error: tolerance * 3, ripple: rippleMaxV * 0.1 })).toBeCloseTo(3, 10);
  });
  it('oscillation は error / tolerance、ショートは Infinity', () => {
    const stage = legacyLimitStage(getStage(2));
    const j = judgeOf(refMeasurement(2));
    expect(closeness(stage, { ...j, short: true })).toBe(Infinity);
    const osc = { ...stage, judge: { type: 'oscillation' as const, fromS: 0, tolerance: 0.1 } };
    expect(closeness(osc, { ...j, error: 0.25 })).toBeCloseTo(2.5, 10);
  });
  it('矢印は 0.9 倍未満で better、1.1 倍超で worse、その間は same', () => {
    expect(trendKind(10, 8.99)).toBe('better');
    expect(trendKind(10, 9)).toBe('same');
    expect(trendKind(10, 11)).toBe('same');
    expect(trendKind(10, 11.01)).toBe('worse');
    expect(trendKind(Infinity, 3)).toBe('better');
  });
  it('measureTrend: 合格・前回なしは null、不合格は誤差の表記つき', () => {
    const stage = legacyLimitStage(getStage(2));
    const far = { ...refMeasurement(2) };
    const farJ = judgeOf(far);
    const mk = (error: number): Measurement => ({ board: far.board, evaluation: { ...far.evaluation, judge: { ...farJ, passed: false, error } } });
    expect(measureTrend(stage, null, mk(0.5))).toBeNull();
    expect(measureTrend(stage, mk(0.5), refMeasurement(2))).toBeNull();
    expect(measureTrend(stage, mk(0.12), mk(0.06))).toEqual({ kind: 'better', from: '12.0%', to: '6.0%' });
    expect(measureTrend(stage, mk(0.06), mk(0.12))?.kind).toBe('worse');
  });
});
