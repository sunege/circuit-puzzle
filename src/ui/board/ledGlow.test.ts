import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../../board/model';
import type { SimResult } from '../../sim/types';
import { CELL } from './geometry';
import { LED_FULL_AMPS, glowShape, ledBrightness, ledGlows, litMeanAround, meanAround, tailMean } from './ledGlow';

describe('tailMean', () => {
  it('最後の 20% の時刻の点だけを平均する', () => {
    const times = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
    const values = times.map((t) => (t >= 0.8 ? 10 : 0));
    expect(tailMean(times, values)).toBeCloseTo(10, 9);
    expect(tailMean(times, times, 0.5)).toBeCloseTo(0.75, 9); // 0.5〜1.0 の平均
  });

  it('点がなければ 0', () => {
    expect(tailMean([], [])).toBe(0);
  });
});

describe('ledBrightness', () => {
  it('0 mA 以下で 0、20 mA 以上で 1、その間は比例', () => {
    expect(ledBrightness(0)).toBe(0);
    expect(ledBrightness(-0.005)).toBe(0);
    expect(ledBrightness(Number.NaN)).toBe(0);
    expect(ledBrightness(0.01)).toBeCloseTo(0.5, 9);
    expect(ledBrightness(LED_FULL_AMPS)).toBe(1);
    expect(ledBrightness(0.05)).toBe(1);
  });
});

function fakeSim(currents: Record<string, number[]>): SimResult {
  const times = Float64Array.from([0, 0.25, 0.5, 0.75, 1]);
  return {
    times,
    voltages: [],
    currents: Object.fromEntries(Object.entries(currents).map(([k, v]) => [k, Float64Array.from(v)])),
    short: null,
    spark: null,
    warnings: [],
  };
}

describe('ledGlows', () => {
  const board = addPart(addPart(EMPTY_BOARD, { type: 'led', x: 2, y: 3, rot: 90 }), { type: 'led', x: 5, y: 1, rot: 0 });
  const [a, b] = board.parts;

  it('LED ごとに、記号の中央へ明るさを付けて返す。流れていない LED は返さない', () => {
    const sim = fakeSim({ [a.id]: [0, 0, 0, 0, 0.01], [b.id]: [0, 0, 0, 0, 0] });
    const glows = ledGlows(board, { issues: [], burned: [], sim });
    expect(glows).toHaveLength(1);
    expect(glows[0].id).toBe(a.id);
    expect(glows[0].level).toBeCloseTo(0.5, 9);
    // rot 90: 中央は基準点の 1 マス下
    expect(glows[0].x).toBeCloseTo(2 * CELL, 9);
    expect(glows[0].y).toBeCloseTo(4 * CELL, 9);
  });

  it('評価がない・検証エラーがある盤は光らせない', () => {
    const sim = fakeSim({ [a.id]: [0.02, 0.02, 0.02, 0.02, 0.02] });
    expect(ledGlows(board, null)).toEqual([]);
    expect(ledGlows(board, { issues: ['上限を超えています'], burned: [], sim })).toEqual([]);
    expect(ledGlows(board, { issues: [], burned: [], sim: null })).toEqual([]);
  });

  it('焼けた LED は、焼けた時刻に届くまでは光り、届いたら(around なしも)光らない', () => {
    const sim = fakeSim({ [a.id]: [0.02, 0.02, 0.02, 0.02, 0.02] });
    const burned = [{ partId: a.id, kind: 'led' as const, value: 0.06, limit: 0.05, what: 'current' as const, atS: 1 }];
    const ev = { issues: [], burned, sim };
    expect(ledGlows(board, ev, { t: 0.5, half: 0.05 }).map((g) => g.id)).toEqual([a.id]);
    expect(ledGlows(board, ev, { t: 1.5, half: 0.05 })).toEqual([]);
    expect(ledGlows(board, ev)).toEqual([]);
  });
});

describe('meanAround', () => {
  const times = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  it('t の前後 half の点を平均する', () => {
    expect(meanAround(times, times, 0.5, 0.1)).toBeCloseTo(0.5, 9); // 0.4・0.5・0.6
    expect(meanAround(times, times.map((t) => (t >= 0.5 ? 1 : 0)), 0.5, 0.1)).toBeCloseTo(2 / 3, 9);
  });
  it('端では窓を切って片側だけ平均する', () => {
    expect(meanAround(times, times, 0, 0.2)).toBeCloseTo(0.1, 9); // 0・0.1・0.2
    expect(meanAround(times, times, 1, 0.2)).toBeCloseTo(0.9, 9); // 0.8・0.9・1.0
    expect(meanAround(times, times, 1.5, 0.2)).toBeCloseTo(1, 9); // 窓に点がない → 最も近い点
  });
  it('窓が刻みより狭ければ最も近い点、点がなければ 0', () => {
    expect(meanAround(times, times, 0.33, 0.01)).toBeCloseTo(0.3, 9);
    expect(meanAround(times, times, 0.37, 0.01)).toBeCloseTo(0.4, 9);
    expect(meanAround([], [], 0.5, 0.1)).toBe(0);
  });
});

describe('glowShape', () => {
  it('level 0.5 で外側の半径 22・不透明度 0.625、芯の半径 6.5・不透明度 0.775', () => {
    const sh = glowShape(0.5);
    expect(sh.outerR).toBeCloseTo(22, 9);
    expect(sh.outerOpacity).toBeCloseTo(0.625, 9);
    expect(sh.coreR).toBeCloseTo(6.5, 9);
    expect(sh.coreOpacity).toBeCloseTo(0.775, 9);
  });
});

describe('litMeanAround(電流が続いている範囲だけで平均する)', () => {
  const times = Array.from({ length: 201 }, (_, i) => i * 0.01); // 0〜2 s、10 ms 刻み
  const step = times.map((t) => (t >= 1 && t < 1.5 ? 0.02 : 0)); // 1.0〜1.5 s だけ 20 mA
  const half = 0.1;

  it('電流が流れ出す前・止まったあとは 0(窓の平均で薄く光らない)', () => {
    expect(litMeanAround(times, step, 0.8, half)).toBe(0);
    expect(litMeanAround(times, step, 0.9, half)).toBe(0); // 窓は 1.0 s に届くが、t が流れ出す前
    expect(litMeanAround(times, step, 1.6, half)).toBe(0);
    expect(litMeanAround(times, step, 1.8, half)).toBe(0);
  });
  it('流れている間は、端でも薄まらず 20 mA のまま', () => {
    for (const t of [1.0, 1.02, 1.25, 1.48]) expect(litMeanAround(times, step, t, half)).toBeCloseTo(0.02, 9);
  });
  it('交流の整流電流(半周期ごとの切れ目)はつなげて、窓の平均で安定して光る', () => {
    const fine = Array.from({ length: 2001 }, (_, i) => i * 1e-4); // 0.2 s、0.1 ms 刻み
    const half1k = fine.map((t) => Math.max(0, 0.02 * Math.sin(2 * Math.PI * 1000 * t))); // 1 kHz の半波
    const a = litMeanAround(fine, half1k, 0.1, 0.01);
    const b = litMeanAround(fine, half1k, 0.10025, 0.01); // 電流のない半周期の中
    expect(a).toBeGreaterThan(0.005);
    expect(b).toBeCloseTo(a, 3);
  });
  it('点がなければ 0。端でも壊れない', () => {
    expect(litMeanAround([], [], 0.5, 0.1)).toBe(0);
    expect(litMeanAround(times, step.map(() => 0.02), 0, half)).toBeCloseTo(0.02, 9);
    expect(litMeanAround(times, step.map(() => 0.02), 2, half)).toBeCloseTo(0.02, 9);
  });
});
