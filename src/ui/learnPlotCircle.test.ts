import { describe, expect, it } from 'vitest';
import { plotData } from '../learn/plot';
import type { PlotFigure } from '../learn/types';
import { figure } from '../learn/validate';
import { plotFrame } from './learnPlot';
import { circleRadius, circleWidth } from './learnPlotCircle';

const fig: PlotFigure = {
  kind: 'plot',
  x: { from: 0, to: 6.2832, pi: true },
  y: { from: -1.25, to: 1.25 },
  curves: [{ y: 'sin(x)' }],
  circle: { angle: 1.0472 },
};

describe('グラフの左の単位円(ゲート 71)', () => {
  it('円の半径はグラフの縦の 1、グラフは円の幅だけ右へずれる', () => {
    const data = plotData(fig);
    const frame = plotFrame(fig, data);
    const plain = plotFrame({ ...fig, circle: undefined }, data);
    const r = circleRadius(data.yRange);
    expect(frame.py(0) - frame.py(1)).toBeCloseTo(r);
    expect(frame.plot.x0 - plain.plot.x0).toBeCloseTo(circleWidth(data.yRange));
    expect(circleWidth(data.yRange)).toBeGreaterThan(2 * r);
    expect(frame.zeroY).toBeCloseTo(plain.zeroY!);
  });

  it('検証: 角は x の範囲の中、y は −1〜1 を含めて書く、名前は 4 文字まで', () => {
    expect(figure(fig, 'f')).toEqual(fig);
    expect(() => figure({ ...fig, circle: { angle: 7 } }, 'f')).toThrow('circle.angle');
    expect(() => figure({ ...fig, y: undefined }, 'f')).toThrow('−1〜1');
    expect(() => figure({ ...fig, y: { from: -0.5, to: 1.5 } }, 'f')).toThrow('−1〜1');
    expect(() => figure({ ...fig, circle: { angle: 1, label: 'abcde' } }, 'f')).toThrow('4 文字');
  });
});
