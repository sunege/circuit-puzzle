import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { carrierTestRaw } from '../stages/carrierTestStage';
import { getReferenceWave } from '../stages/target';
import { validateStage } from '../stages/validate';
import type { StageDef } from '../stages/types';
import { ampSoundWave, soundWindow } from './screens/ampSoundButtons';
import { toSoundSamples } from './soundBuffer';
import { wholePeriods } from './wholePeriods';

describe('wholePeriods(T227)', () => {
  it('400 Hz の正弦波は 2.5 ms の整数倍(1 ステップ以内)で、最初の値は中間のすぐ上', () => {
    const n = 2001;
    const times = new Float64Array(n);
    const values = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      times[i] = i * 1e-5;
      values[i] = Math.sin(2 * Math.PI * 400 * (times[i] as number) + 0.3);
    }
    const w = wholePeriods({ times, values });
    const len = ((w.times[w.times.length - 1] as number) - (w.times[0] as number)) + 1e-5;
    const periods = len / 2.5e-3;
    expect(Math.abs(len - Math.round(periods) * 2.5e-3)).toBeLessThanOrEqual(1e-5 + 1e-12);
    expect(w.values[0] as number).toBeGreaterThanOrEqual(0);
    expect(w.values[0] as number).toBeLessThan(0.03);
  });
  it('横切りが 1 回だけの波はそのまま返す', () => {
    const times = Float64Array.from({ length: 11 }, (_, i) => i * 0.1);
    const values = Float64Array.from({ length: 11 }, (_, i) => i / 10);
    const w = wholePeriods({ times, values });
    expect(w.times.length).toBe(11);
    expect(w.values.length).toBe(11);
  });
});

describe('発振の面の音の長さ(T227)', () => {
  const base = getStage(30);
  const stage: StageDef = { ...base, durationS: 3, sound: true }; // 周期が何回も入る長さで切り方を見る
  it('oscillation の面は目標が整数個の周期に切れる', () => {
    expect(base.judge.type).toBe('oscillation');
    const ref = getReferenceWave(stage);
    if (!ref) throw new Error('no wave');
    const win = soundWindow(ref, stage.judge.fromS);
    const cut = ampSoundWave(stage, 'target', null);
    if (!cut) throw new Error('no wave');
    expect(cut.times.length).toBeLessThan(win.times.length);
    expect(cut.times.length).toBeGreaterThan(win.times.length / 2);
    const mid = (Math.max(...win.values) + Math.min(...win.values)) / 2;
    expect(cut.values[0] as number).toBeGreaterThanOrEqual(mid);
  });
  it('waveform の面は今と同じ長さ', () => {
    const s = getStage(80);
    expect(ampSoundWave(s, 'target', null)?.times.length).toBe(getReferenceWave(s)?.times.length);
  });
});

describe('soundScaleV と刻み(T227)', () => {
  it('±9 V の方形波は soundScaleV 9 で最大 0.8 のまま切れない', () => {
    const n = 2000;
    const times = Float64Array.from({ length: n }, (_, i) => i * 1e-5);
    const values = Float64Array.from({ length: n }, (_, i) => (Math.floor(i / 50) % 2 === 0 ? 9 : -9));
    const out = toSoundSamples(times, values, 48000, 1, 9);
    const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(Math.abs(peak - 0.8)).toBeLessThanOrEqual(0.01);
  });
  const raw = (patch: Record<string, unknown>): Record<string, unknown> => ({ ...carrierTestRaw(), judge: { type: 'envelope', tolerance: 0.05 }, ...patch });
  it('dtS 1e-5 は 0.3 s まで、2e-5 は 0.6 s まで。3e-5 は拒む', () => {
    expect(() => validateStage(raw({ dtS: 1e-5, durationS: 0.3 }))).not.toThrow();
    expect(() => validateStage(raw({ dtS: 1e-5, durationS: 0.31 }))).toThrow();
    expect(() => validateStage(raw({ dtS: 2e-5, durationS: 0.6 }))).not.toThrow();
    expect(() => validateStage(raw({ dtS: 3e-5, durationS: 0.1 }))).toThrow();
  });
  it('soundScaleV は正の有限の数だけ。sound のない面は拒む', () => {
    expect(validateStage(raw({ soundScaleV: 9 })).soundScaleV).toBe(9);
    for (const v of [0, -1, NaN]) expect(() => validateStage(raw({ soundScaleV: v }))).toThrow();
    expect(() => validateStage(raw({ sound: undefined, soundScaleV: 9 }))).toThrow();
  });
});
