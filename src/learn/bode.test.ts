import { describe, expect, it } from 'vitest';
import { BODE_POINTS, bodeData, bodeResponse, freqLabel } from './bode';
import type { BodeFigure } from './types';
import { figure } from './validate';

const RC = 1e-4; // 1 kΩ × 0.1 µF
const FC = 1591.55;
const lowpass: BodeFigure = {
  kind: 'bode',
  curves: [{ num: [1], den: ['R*C', 1] }],
  params: { R: 1000, C: 1e-7 },
  fMin: 10,
  fMax: 100000,
};
const lc = { num: [88e-6 / 1000, 0], den: [88e-6 * 4.7e-7, 88e-6 / 1000, 1] };

describe('bodeResponse', () => {
  it('ローパス', () => {
    const at = bodeResponse([1], [RC, 1], FC);
    expect(at.db).toBeCloseTo(-3.01, 2);
    expect(at.phaseDeg).toBeCloseTo(-45, 1);
    const ten = bodeResponse([1], [RC, 1], 15915.5);
    expect(ten.db).toBeCloseTo(-20.04, 2);
    expect(ten.phaseDeg).toBeCloseTo(-84.29, 2);
  });

  it('ハイパス', () => {
    const at = bodeResponse([RC, 0], [RC, 1], FC);
    expect(at.db).toBeCloseTo(-3.01, 2);
    expect(at.phaseDeg).toBeCloseTo(45, 1);
  });

  it('並列 LC', () => {
    expect(bodeResponse(lc.num, lc.den, 24747.4).ratio).toBeCloseTo(1, 3);
    const above = bodeResponse(lc.num, lc.den, 25000);
    expect(above.ratio).toBeCloseTo(0.5587, 4);
    expect(above.phaseDeg).toBeCloseTo(-56.03, 1);
    expect(bodeResponse(lc.num, lc.den, 20000).ratio).toBeCloseTo(0.03186, 5);
  });
});

describe('bodeData', () => {
  it('241 点で、両端を含む', () => {
    const d = bodeData(lowpass);
    expect(d.fs).toHaveLength(BODE_POINTS);
    expect(d.fs[0]).toBe(10);
    expect(d.fs.at(-1)).toBe(100000);
    expect(d.fs[60]).toBeCloseTo(100, 6);
  });

  it('3 次は位相を −270° までつなぐ', () => {
    const d = bodeData({
      kind: 'bode',
      curves: [{ num: [1], den: ['1/w^3', '2/w^2', '2/w', 1] }],
      params: { w: 6283.185 },
      fMin: 100,
      fMax: 100000,
    });
    const { phase, gain } = d.curves[0]!;
    const near = d.fs.reduce((best, f, i) => (Math.abs(Math.log(f / 1000)) < Math.abs(Math.log(d.fs[best]! / 1000)) ? i : best), 0);
    expect(phase[near]).toBeCloseTo(-135, 0);
    expect(gain[near]).toBeCloseTo(-3.01, 1);
    expect(phase.at(-1)).toBeCloseTo(-268.85, 2);
    expect(phase.every((p, i) => i === 0 || Math.abs(p - phase[i - 1]!) < 180)).toBe(true);
    expect(d.phaseRange).toEqual([-270, 0]);
    expect(d.phaseTicks.map((t) => t.label)).toEqual(['−270°', '−180°', '−90°', '0°']);
    expect(d.gainRange).toEqual([-80, 0]);
    expect(d.gainTicks.map((t) => t.label)).toEqual(['−80 dB', '−60 dB', '−40 dB', '−20 dB', '0 dB']);
  });

  it('横の札と dB の範囲', () => {
    const d = bodeData(lowpass);
    expect(d.fTicks.map((t) => t.label).filter((l) => l !== '')).toEqual(['10', '100', '1k', '10k', '100k']);
    expect(d.fTicks).toHaveLength(9 * 4 + 1);
    expect(d.gainRange).toEqual([-40, 0]);
    expect(d.phaseRange).toEqual([-90, 0]);
    expect(d.phaseTicks.map((t) => t.label)).toEqual(['−90°', '−45°', '0°']);
  });

  it('倍は 0 から 1・2・5 の区切りまで', () => {
    const d = bodeData({ kind: 'bode', curves: [lc], gain: 'ratio', fMin: 15000, fMax: 40000 });
    expect(d.gainRange).toEqual([0, 1]);
    expect(d.gainTicks.map((t) => t.label)).toEqual(['0', '0.2', '0.4', '0.6', '0.8', '1']);
    const amp = bodeData({ kind: 'bode', curves: [{ num: [3], den: [1] }], gain: 'ratio', fMin: 10, fMax: 100 });
    expect(amp.gainRange).toEqual([0, 5]);
  });

  it('10 のべきが 2 本ない範囲は、2〜9 倍にも札', () => {
    const d = bodeData({ kind: 'bode', curves: [lc], fMin: 15000, fMax: 40000 });
    expect(d.fTicks.map((t) => t.label)).toEqual(['20k', '30k', '40k']);
    expect(freqLabel(1e6)).toBe('1M');
  });

  it('2 倍未満の拡大図は、等間隔の目盛りに札', () => {
    const d = bodeData({ kind: 'bode', curves: [lc], fMin: 24300, fMax: 25200 });
    const labels = d.fTicks.map((t) => t.label);
    expect(labels.length).toBeGreaterThanOrEqual(3);
    expect(labels).toEqual(['24.4k', '24.6k', '24.8k', '25k', '25.2k']);
    expect(d.fTicks.every((t) => t.value >= 24300 && t.value <= 25200)).toBe(true);
  });
});

describe('検証', () => {
  const base = { kind: 'bode', curves: [{ num: [1], den: ['R*C', 1] }], params: { R: 1000, C: 1e-7 }, fMin: 10, fMax: 1000 };
  const bad = (patch: object, reason: RegExp): void => expect(() => figure({ ...base, ...patch }, 'f')).toThrow(reason);

  it('正しい図はそのまま通る', () => {
    const full = {
      ...base,
      gain: 'ratio',
      phase: true,
      marks: [{ f: 100, text: 'fc' }],
      points: [{ curve: 0, f: 100, gain: 0.5, text: '測定' }],
      caption: '説明',
    };
    expect(figure(full, 'f')).toEqual(full);
  });

  it('理由つきで不正', () => {
    bad({ fMax: 10.05 }, /1.01 倍以上/);
    bad({ fMin: 0 }, /fMin は 0 より大きい/);
    bad({ fMax: 1e8 }, /1e6 倍以下/);
    bad({ curves: [{ num: [1], den: [0, 1] }] }, /den\[0\] は 0 にできません/);
    bad({ curves: [{ num: [1], den: ['x', 1] }] }, /x・t は使えません/);
    bad({ curves: [{ num: [1], den: ['R*L', 1] }] }, /知らない名前 L/);
    bad({ curves: [{ num: ['1/0'], den: [1] }] }, /有限ではありません/);
    bad({ curves: [{ num: [], den: [1] }] }, /num は 1〜6 個/);
    bad({ curves: [] }, /curves は 1〜3 個/);
    bad({ gain: 'linear' }, /db か ratio/);
    bad({ points: [{ curve: 3, f: 100, gain: 1 }] }, /curve は 0〜0 の整数/);
    bad({ marks: [{ f: 5000, text: 'fc' }] }, /marks\[0\]\.f は 10〜1000/);
  });
});
