import { describe, expect, it } from 'vitest';
import { spectrumSpanLabel } from './graphSpectrum';
import { DEFAULT_LAB_VIEW, spectrumWindow } from './labView';
import { spectrum, spectrumPeak } from './spectrum';
import type { Spectrum } from './spectrum';

// 最初の 0.3 s は 440 Hz、あとの 0.3 s は 880 Hz の波(1 V)。
const DT = 1 / 48000;
const times = Float64Array.from({ length: 28801 }, (_, i) => i * DT);
const values = times.map((t) => Math.sin(2 * Math.PI * (t < 0.3 ? 440 : 880) * t));
const D = 0.6;

/** 時刻 t・区間 span(null は全体)のスペクトルの、いちばん大きい点の周波数。 */
function peakAt(span: number | null, t: number): { sp: Spectrum; f: number } {
  const w = spectrumWindow({ ...DEFAULT_LAB_VIEW, fftSpan: span }, D, t);
  const sp = spectrum(times, values, w.t0, w.t1, 8192);
  let best = 1;
  for (let k = 1; k < sp.amp.length; k++) if (sp.amp[k] > sp.amp[best]) best = k;
  return { sp, f: best * sp.df };
}

describe('スペクトルの区間(T278)', () => {
  it('t = 0.15 なら、ピークは 440 Hz の近く', () => expect(Math.abs(peakAt(0.05, 0.15).f - 440)).toBeLessThan(40));
  it('t = 0.45 なら、ピークは 880 Hz の近く', () => expect(Math.abs(peakAt(0.05, 0.45).f - 880)).toBeLessThan(40));
  it('全体なら、両方が出る', () => {
    const { sp } = peakAt(null, 0.15);
    expect(spectrumPeak(sp, 440).a).toBeGreaterThan(0.3);
    expect(spectrumPeak(sp, 880).a).toBeGreaterThan(0.3);
  });
});

describe('spectrumSpanLabel', () => {
  it('時刻のまわり', () => expect(spectrumSpanLabel({ t0: 0.275, t1: 0.325 }, 0.6, true)).toBe('t = 300 ms のまわり 50 ms'));
  it('全体', () => expect(spectrumSpanLabel({ t0: 0, t1: 0.6 }, 0.6, false)).toBe('0〜600 ms の全体'));
});
