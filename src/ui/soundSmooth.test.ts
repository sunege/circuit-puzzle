import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { getReferenceWave } from '../stages/target';
import { AMP_FULL_SCALE_V, ampSoundSamples } from './screens/ampSoundButtons';
import { toSoundSamples } from './soundBuffer';
import { movingAverage, needsCarrierSmoothing } from './soundSmooth';

// 振幅(最大から最小の半分)を、中心付近の窓で見る
function amplitudeOf(v: Float64Array, hz: number, dt: number): number {
  let s = 0;
  let c = 0;
  for (let i = 0; i < v.length; i++) {
    s += (v[i] as number) * Math.sin(2 * Math.PI * hz * i * dt);
    c += (v[i] as number) * Math.cos(2 * Math.PI * hz * i * dt);
  }
  return (2 * Math.hypot(s, c)) / v.length;
}

describe('movingAverage(T223)', () => {
  const dt = 2e-7;
  const n = 20000; // 4 ms
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    t[i] = i * dt;
    v[i] = Math.sin(2 * Math.PI * 500 * t[i]) + 0.3 * Math.sin(2 * Math.PI * 25000 * t[i]);
  }
  const a = movingAverage(t, v);
  // 端の影響を避けて中ほどの 2 ms(500 Hz がちょうど 1 周期)だけ測る
  const mid = a.subarray(5000, 15000);
  it('25 kHz の成分がほぼ消える', () => {
    expect(amplitudeOf(mid, 25000, dt)).toBeLessThan(0.003);
  });
  it('500 Hz は sin(π f w)/(π f w) 倍(約 0.98)に残る', () => {
    const x = Math.PI * 500 * 2e-4;
    const gain = amplitudeOf(mid, 500, dt);
    expect(gain).toBeCloseTo(Math.sin(x) / x, 1);
  });
  it('刻み 1e-6 以下の面だけ平滑化する', () => {
    expect(needsCarrierSmoothing(2e-7)).toBe(true);
    expect(needsCarrierSmoothing(1e-6)).toBe(true);
    expect(needsCarrierSmoothing(1e-4)).toBe(false);
    expect(needsCarrierSmoothing(undefined)).toBe(false);
  });
});

describe('面 88 の目標の音(T223)', () => {
  it('細かい揺れが移動平均なしより十分小さい', () => {
    const st = getStage(88);
    const smooth = ampSoundSamples(st, 'target', null, 48000) as Float32Array;
    const raw = getReferenceWave(st);
    expect(raw).not.toBeNull();
    const rough = (a: ArrayLike<number>): number => {
      let s = 0;
      for (let i = 1; i < a.length; i++) s += ((a[i] as number) - (a[i - 1] as number)) ** 2;
      return s / a.length;
    };
    const w = raw as { times: Float64Array; values: Float64Array };
    const from = w.times.findIndex((x) => x >= (st.judge.fromS ?? 0) - 1e-12);
    const unsmoothed = toSoundSamples(w.times.subarray(from), w.values.subarray(from), 48000, 1, AMP_FULL_SCALE_V);
    expect(rough(smooth)).toBeLessThan(rough(unsmoothed) / 5);
  });
});
