import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { getTarget } from '../stages/target';
import { evaluateBoard } from '../stages/evaluate';
import { withFixedParts } from '../board/model';
import { canZoomJudge, CLIP_SPAN, clipSeries, fitOutputRange, JUDGE_ZOOM_SPAN, judgeYRange, sampleWindow, timeWindow } from './graphRange';
import { niceTicks } from './graph';

describe('canZoomJudge / timeWindow', () => {
  it('ripple の面だけ拡大でき、判定区間は fromS〜durationS', () => {
    const s9 = getStage(9);
    const s2 = getStage(2);
    expect(canZoomJudge(s9)).toBe(true);
    expect(canZoomJudge(s2)).toBe(false);
    expect(timeWindow(s9, 'judge')).toEqual({ t0: 0.5, t1: 1 });
    expect(timeWindow(s9, 'full')).toEqual({ t0: 0, t1: 1 });
    // ripple でない面は judge でも全体
    expect(timeWindow(s2, 'judge')).toEqual({ t0: 0, t1: s2.durationS });
  });
});

describe('judgeYRange', () => {
  it('平均 ± max(リップル上限, 測定リップル, 帯の幅) × 0.75', () => {
    // 帯の幅 = 2 × 0.05 × 4 = 0.4、リップル上限 0.4、測定 0.2 → 0.4 × 0.75 = 0.3
    const r = judgeYRange({ average: 4, rippleMaxV: 0.4, tolerance: 0.05, ripple: 0.2, values: [] });
    expect(r.lo).toBeCloseTo(4 - 0.4 * JUDGE_ZOOM_SPAN);
    expect(r.hi).toBeCloseTo(4 + 0.4 * JUDGE_ZOOM_SPAN);
  });

  it('測定したリップルが大きければ、それに合わせて広げる', () => {
    const r = judgeYRange({ average: 4, rippleMaxV: 0.15, tolerance: 0.01, ripple: 1, values: [] });
    expect(r.lo).toBeCloseTo(3.25);
    expect(r.hi).toBeCloseTo(4.75);
  });

  it('測定前(ripple = null)はリップル上限と帯で決まる', () => {
    const r = judgeYRange({ average: 2, rippleMaxV: 0.15, tolerance: 0.02, ripple: null, values: [] });
    expect(r.hi - r.lo).toBeCloseTo(2 * 0.15 * JUDGE_ZOOM_SPAN);
  });

  it('目標・出力の値がはみ出すなら、それも入るように広げる', () => {
    const r = judgeYRange({ average: 4, rippleMaxV: 0.4, tolerance: 0.05, ripple: 0.2, values: [[3.9, 4.1], [2.5, 4.0]] });
    expect(r.lo).toBeLessThan(2.5);
    expect(r.hi).toBeCloseTo(4.3);
  });

  it('入るなら範囲は変えない', () => {
    const r = judgeYRange({ average: 4, rippleMaxV: 0.4, tolerance: 0.05, ripple: null, values: [[3.8, 4.2]] });
    expect(r.lo).toBeCloseTo(3.7);
    expect(r.hi).toBeCloseTo(4.3);
  });
});

describe('clipSeries / sampleWindow', () => {
  it('clipSeries は t0 以降の点だけを取り出し、最初の点の時刻を返す', () => {
    const samples = Float64Array.from({ length: 11 }, (_, i) => i); // 0〜1 s を 0.1 s 刻み
    const c = clipSeries(samples, 1, 0.5);
    expect(c.t0).toBeCloseTo(0.5);
    expect(c.t1).toBe(1);
    expect(Array.from(c.values)).toEqual([5, 6, 7, 8, 9, 10]);
    // 刻みの途中なら次の点から
    const d = clipSeries(samples, 1, 0.55);
    expect(d.t0).toBeCloseTo(0.6);
    expect(d.values[0]).toBe(6);
    // t0 = 0 はそのまま
    expect(clipSeries(samples, 1, 0).values).toBe(samples);
  });

  it('sampleWindow は区間を n 点で、最も近い時刻の値を取る', () => {
    const times = Float64Array.from({ length: 101 }, (_, i) => i * 0.01);
    const values = Float64Array.from(times, (t) => t * 10);
    const w = sampleWindow(times, values, 0.5, 1, 6);
    expect(w.length).toBe(6);
    expect(w[0]).toBeCloseTo(5);
    expect(w[5]).toBeCloseTo(10);
    expect(w[1]).toBeCloseTo(6);
  });
});

describe('面 9 の拡大の範囲', () => {
  it('想定解のリップルの山と谷・上限の点線が入り、目盛りが細かい', () => {
    const stage = getStage(9);
    if (stage.judge.type !== 'ripple') throw new Error('面 9 は ripple');
    const target = getTarget(stage);
    const ev = evaluateBoard(stage, withFixedParts(stage.fixedParts, stage.reference));
    const ripple = ev.judge?.ripple ?? 0;
    expect(ripple).toBeGreaterThan(0);
    const avg = target.average ?? 0;
    const clipped = clipSeries(target.samples[0], stage.durationS, stage.judge.fromS);
    const r = judgeYRange({ average: avg, rippleMaxV: stage.judge.rippleMaxV, tolerance: stage.judge.tolerance, ripple, values: [clipped.values] });
    // リップル上限の点線(平均 ± 0.2 V)が範囲に入る
    expect(r.lo).toBeLessThan(avg - stage.judge.rippleMaxV / 2);
    expect(r.hi).toBeGreaterThan(avg + stage.judge.rippleMaxV / 2);
    // 0〜5 V の全体より十分に狭い(リップルが縦の 1/4 以上を占める)
    expect(ripple / (r.hi - r.lo)).toBeGreaterThan(0.25);
    expect(niceTicks(r.lo, r.hi, 7).length).toBeGreaterThanOrEqual(4);
  });
});

describe('fitOutputRange(T49)', () => {
  const base = { lo: 0, hi: 10 };

  it('出力が範囲の中なら基準のまま', () => {
    expect(fitOutputRange(base, [Float64Array.from([1, 5, 9])])).toEqual({ lo: 0, hi: 10, overMax: null, underMin: null });
  });

  it('はみ出しが幅の 2 倍以内なら出力まで広げる(切らない)', () => {
    expect(fitOutputRange(base, [Float64Array.from([-15, 30])])).toEqual({ lo: -15, hi: 30, overMax: null, underMin: null });
  });

  it('上に幅の 2 倍を超えてはみ出すと、目標の範囲 + 幅 × 2 で切って最大値を返す', () => {
    const r = fitOutputRange(base, [Float64Array.from([0, 1200, 3])]);
    expect(CLIP_SPAN).toBe(2);
    expect(r).toEqual({ lo: 0, hi: 30, overMax: 1200, underMin: null });
  });

  it('下にはみ出すと最小値を返す。片側だけ切ってもう片側は広げる', () => {
    const r = fitOutputRange(base, [Float64Array.from([-500, 25])]);
    expect(r).toEqual({ lo: -20, hi: 25, overMax: null, underMin: -500 });
  });

  it('非有限の値は無視する。基準の幅が 0 なら切らない', () => {
    expect(fitOutputRange(base, [Float64Array.from([NaN, Infinity, 2])]).hi).toBe(10);
    expect(fitOutputRange({ lo: 0, hi: 0 }, [Float64Array.from([100])])).toEqual({ lo: 0, hi: 100, overMax: null, underMin: null });
  });
});
