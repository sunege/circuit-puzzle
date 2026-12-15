import { describe, expect, it } from 'vitest';
import { responseData, responseLabel, responseSamples } from './response';
import type { ResponseFigure } from './types';
import { figure } from './validate';

/** 相対誤差 1e-3 */
const close = (value: number, expected: number): void => {
  expect(Math.abs(value - expected) / Math.abs(expected)).toBeLessThan(1e-3);
};

const drum: ResponseFigure = {
  kind: 'response',
  input: 'impulse',
  curves: [{ num: ['L/R', 0], den: ['L*C', 'L/R', 1], label: 'ドラム' }],
  params: { L: 0.47, C: 3.2e-6, R: 6800 },
  tMax: 0.05,
};

describe('responseSamples', () => {
  // tMax = 4 ms の 401 点は 10 µs 刻み
  it('ローパスのステップとインパルス', () => {
    const step = responseSamples([1], [1e-3, 1], 'step', 0.004);
    expect(step).toHaveLength(401);
    close(step[100]!, 0.63212);
    close(step[200]!, 0.86466);
    const impulse = responseSamples([1], [1e-3, 1], 'impulse', 0.004);
    close(impulse[0]!, 1000);
    close(impulse[100]!, 367.88);
  });

  it('ハイパスのステップは直達で 1 から始まる', () => {
    const y = responseSamples([1e-3, 0], [1e-3, 1], 'step', 0.004);
    close(y[0]!, 1);
    close(y[100]!, 0.36788);
  });

  it('ζ = 0.1 のステップの山と終わりの値', () => {
    const y = responseSamples([1], [1, 0.2, 1], 'step', 10);
    const max = Math.max(...y);
    expect(Math.abs((y.indexOf(max) * 10) / 400 - 3.157)).toBeLessThan(0.03);
    close(max, 1.7292);
    close(y[400]!, 1.3369);
  });

  it('ドラムのタンクのインパルス', () => {
    const data = responseData(drum);
    close(data.ts[80]!, 0.01);
    close(data.curves[0]![80]!, -11.669);
    close(data.curves[0]![400]!, -14.548);
  });
});

describe('responseData・responseLabel', () => {
  it('y の範囲は 0 を含み、全部の値が入る', () => {
    const { yRange, curves } = responseData(drum);
    expect(yRange[0]).toBeLessThanOrEqual(0);
    expect(yRange[1]).toBeGreaterThanOrEqual(0);
    expect(curves.flat().every((v) => v >= yRange[0] && v <= yRange[1])).toBe(true);
  });

  it('読み上げは入力の種類・label・印の文', () => {
    expect(responseLabel({ ...drum, marks: [{ t: 0.0077, text: '1 周期' }] })).toBe('インパルス応答: ドラム、1 周期');
    expect(responseLabel({ kind: 'response', input: 'step', curves: [{ num: [1], den: [1, 1] }], tMax: 1 })).toBe('ステップ応答');
  });
});

describe('response の検証', () => {
  const curve = { num: [1], den: [1, 2] };
  const response = (extra: Record<string, unknown>): unknown => ({ kind: 'response', input: 'step', curves: [curve], tMax: 1, ...extra });

  it('正しい図を通す', () => {
    const fig = { ...drum, marks: [{ t: 0.05, text: '終わり' }], points: [{ curve: 0, t: 0, y: 1, text: '測定' }], caption: '図' };
    expect(figure(fig, 'f')).toEqual(fig);
  });

  it.each([
    [{ input: 'ramp' }, /input は step か impulse/],
    [{ input: 'impulse', curves: [{ num: [1, 0], den: [1, 1] }] }, /impulse では den より少なく/],
    [{ curves: [{ num: [1, 1, 1], den: [1, 1] }] }, /num は den より多くできません/],
    [{ curves: [{ num: [1], den: [1] }] }, /den は 2〜5 個/],
    [{ curves: [{ num: [1], den: [0, 1] }] }, /den\[0\] は 0 にできません/],
    [{ curves: [curve, curve, curve, curve] }, /curves は 1〜3 個/],
    [{ tMax: 0 }, /tMax は 0 より大きい/],
    [{ marks: [{ t: 2, text: 'a' }] }, /marks\[0\]\.t は 0 より大きく 1 以下/],
    [{ marks: [{ t: 0, text: 'a' }] }, /marks\[0\]\.t は 0 より大きく/],
    [{ points: [{ curve: 1, t: 0, y: 0 }] }, /points\[0\]\.curve は 0〜0/],
    [{ points: [{ t: -1, y: 0 }] }, /points\[0\]\.t は 0〜1/],
  ])('不正な図は理由つきで落とす %#', (extra, reason) => {
    expect(() => figure(response(extra), 'f')).toThrow(reason);
  });
});
