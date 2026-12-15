import { describe, expect, it } from 'vitest';
import { getStage } from '../stages';
import { harmonicAmps, spectrumFigureData, spectrumLabel } from './spectrum';
import type { SpectrumFigure } from './types';
import { figure } from './validate';

/** 相対誤差 1e-3。0 は 0.001 未満 */
const close = (values: readonly number[], expected: readonly number[]): void => {
  expect(values).toHaveLength(expected.length);
  expected.forEach((e, i) => {
    if (e === 0) expect(values[i]!).toBeLessThan(1e-3);
    else expect(Math.abs(values[i]! - e) / e).toBeLessThan(1e-3);
  });
};

const reference = (stage: number, harmonics: number): SpectrumFigure => ({
  kind: 'spectrum',
  stage,
  show: 'reference',
  probe: 'OUT',
  fundamental: 250,
  harmonics,
  fromS: 0.012,
});

describe('harmonicAmps', () => {
  it('2 つの波の振幅を、その倍音の所にだけ出す', () => {
    const times = Array.from({ length: 2001 }, (_, i) => i * 1e-5);
    const values = times.map((t) => 2 * Math.sin(2 * Math.PI * 300 * t) + Math.cos(2 * Math.PI * 500 * t));
    close(harmonicAmps(times, values, 0, 0.02, 100, 6), [0, 0, 2, 0, 1, 0]);
  });
});

describe('spectrumFigureData', () => {
  it('ローパスを通した方形波(id 95)は奇数倍だけ', () => {
    const data = spectrumFigureData(getStage(95), reference(95, 9));
    close(data.amps, [5.1026, 0, 0.8658, 0, 0.3298, 0, 0.1712, 0, 0.1044]);
    expect(data.yMax).toBe(10);
    expect(spectrumLabel(reference(95, 9), data.amps)).toBe('スペクトル: 1 倍 5.10 V、3 倍 0.87 V、5 倍 0.33 V、7 倍 0.17 V、9 倍 0.10 V');
  });

  it('デューティ比 1/4 のパルス(id 94)は 4 倍が抜ける', () => {
    const { amps } = spectrumFigureData(getStage(94), reference(94, 8));
    close(amps, [8.039, 5.729, 2.764, 0.09, 1.556, 1.908, 1.22, 0.09]);
    expect(amps[3]!).toBeLessThan(amps[1]! / 50);
  });

  it('理論の値が大きいときは、縦軸をそれに合わせる', () => {
    expect(spectrumFigureData(getStage(95), { ...reference(95, 3), expect: [12] }).yMax).toBe(20);
  });
});

describe('spectrum の検証', () => {
  // 単元の面 737 は 0.02 s
  const base = { kind: 'spectrum', stage: 737, show: 'reference', probe: 'OUT', fundamental: 250, harmonics: 9, fromS: 0.008 };

  it('正しい図を通す', () => {
    const fig = { ...base, expect: [5, 0, 1], caption: '図' };
    expect(figure(fig, 'f')).toEqual(fig);
    expect(figure({ ...base, fromS: 0 }, 'f')).toEqual({ ...base, fromS: 0 });
  });

  it.each([
    [{ fromS: 0.007 }, /整数倍ではありません\(3\.25 周期\)/],
    [{ fromS: 0.02 }, /fromS は 0 以上 0\.02 秒未満/],
    [{ fundamental: 0 }, /fundamental は 0 より大きい/],
    [{ harmonics: 17 }, /harmonics は 2〜16 の整数/],
    [{ harmonics: 2.5 }, /harmonics は 2〜16 の整数/],
    [{ probe: 'ない' }, /ない がステージ 737 の電圧の測定点にも印にもありません/],
    [{ harmonics: 2, expect: [1, 2, 3] }, /expect は 1〜2 個/],
    [{ expect: [-1] }, /expect\[0\] は 0 以上/],
  ])('不正な図は理由つきで落とす %#', (extra, reason) => {
    expect(() => figure({ ...base, ...extra }, 'f')).toThrow(reason);
  });
});
