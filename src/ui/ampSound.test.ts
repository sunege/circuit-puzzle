import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { ampSoundShown, ampSoundSamples, showsAmpSound } from './screens/ampSoundButtons';
import { getReferenceWave } from '../stages/target';
import { toSoundSamples } from './soundBuffer';

function sine(amp: number, n = 2001): { t: Float64Array; v: Float64Array } {
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    t[i] = (i / (n - 1)) * 0.02;
    v[i] = 1 + amp * Math.sin(2 * Math.PI * 500 * (t[i] as number));
  }
  return { t, v };
}
const peak = (a: Float32Array): number => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('toSoundSamples の fullScaleV(T196)', () => {
  it('±1.05 V は約 0.336', () => {
    const { t, v } = sine(1.05);
    expect(peak(toSoundSamples(t, v, 8000, 1, 2.5))).toBeCloseTo(0.336, 2);
  });
  it('±5 V は ±0.8 で切れる', () => {
    const { t, v } = sine(5);
    expect(peak(toSoundSamples(t, v, 8000, 1, 2.5))).toBeCloseTo(0.8, 5);
  });
  it('引数なしは最大 0.8 にそろえる', () => {
    const { t, v } = sine(1.05);
    expect(peak(toSoundSamples(t, v, 8000))).toBeCloseTo(0.8, 1);
  });
});

describe('音の面のボタン', () => {
  it('音の面だけ出る', () => {
    expect(showsAmpSound(getStage(80))).toBe(true);
    expect(showsAmpSound(getStage(1))).toBe(false);
  });
  it('「出力」は測定の前は隠れ、「目標」はいつでも', () => {
    expect(ampSoundShown('target', null)).toBe(true);
    expect(ampSoundShown('output', null)).toBe(false);
  });
  it('目標の音の振れ幅は 0.34 付近', () => {
    const s = ampSoundSamples(getStage(80), 'target', null, 8000);
    expect(s).not.toBeNull();
    expect(peak(s as Float32Array)).toBeGreaterThan(0.3);
    expect(peak(s as Float32Array)).toBeLessThan(0.4);
  });
  it('目標の音は階段になっていない(想定解の生の波形となめらかに補間したものと同じ)', () => {
    for (const id of [80, 81, 82, 83, 84, 85]) {
      const stage = getStage(id);
      const wave = getReferenceWave(stage);
      expect(wave).not.toBeNull();
      const w = wave as NonNullable<typeof wave>;
      const rate = 48000;
      const s = ampSoundSamples(stage, 'target', null, rate) as Float32Array;
      const ref = toSoundSamples(w.times, w.values, rate, 1, 2.5);
      expect(s.length).toBe(ref.length);
      let diff = 0;
      for (let i = 0; i < s.length; i++) {
        diff = Math.max(diff, Math.abs((s[i] as number) - (ref[i] as number)));
      }
      expect(diff).toBe(0);
    }
  });
});
