// 関数のグラフの左の単位円(ゲート 71)。縦の縮尺と原点の高さをグラフにそろえ、点の高さをグラフの点へ破線でつなぐ。
import type { PlotCircle } from '../learn/types';
import { s } from './board/svg';
import { WAVE_FONT, WAVE_PLOT } from './learnWavePlace';

const LEFT = 6; // 図の左端と円の間
const GAP = 14; // 円と縦軸の目盛りの札の間
const num = (v: number): string => String(Math.round(v * 10) / 10);

/** 1 あたりの px(グラフの縦と同じ) */
export function circleRadius(yRange: readonly [number, number]): number {
  return (WAVE_PLOT.y1 - WAVE_PLOT.y0) / (yRange[1] - yRange[0]);
}

/** 円の区画の幅(グラフはこのぶん右へずれる) */
export function circleWidth(yRange: readonly [number, number]): number {
  return LEFT + 2 * circleRadius(yRange) + GAP;
}

export interface CircleTarget {
  zeroY: number; // グラフの y = 0 の px
  pointX: number; // グラフの点の px(x = angle)
  pointY: number; // グラフの点の px(y = sin angle)
}

/** 円・軸・半径・角の弧・点からグラフの点への破線。円の中心は (LEFT + r, zeroY) */
export function circleEls(c: PlotCircle, yRange: readonly [number, number], at: CircleTarget): SVGElement[] {
  const r = circleRadius(yRange);
  const cx = LEFT + r;
  const cy = at.zeroY;
  const px = cx + r * Math.cos(c.angle);
  const py = cy - r * Math.sin(c.angle);
  const line = (cls: string, x1: number, y1: number, x2: number, y2: number): SVGLineElement =>
    s('line', { class: cls, x1: num(x1), y1: num(y1), x2: num(x2), y2: num(y2) });
  const out: SVGElement[] = [
    line('pl-zero', cx - r - 4, cy, cx + r + 4, cy),
    line('pl-zero', cx, cy - r - 4, cx, cy + r + 4),
    s('circle', { class: 'pl-circle', cx: num(cx), cy: num(cy), r: num(r) }),
    line('pl-mark', px, py, px, cy), // 点の高さ
    line('pl-link', px, py, at.pointX, at.pointY), // 同じ高さのグラフの点へ
  ];
  // 角の弧(反時計回り)と θ
  const a = Math.min(Math.abs(c.angle), 2 * Math.PI - 0.01);
  const ar = Math.max(10, r * 0.28);
  const large = a > Math.PI ? 1 : 0;
  out.push(s('path', { class: 'pl-arc', d: `M${num(cx + ar)} ${num(cy)}A${num(ar)} ${num(ar)} 0 ${large} 0 ${num(cx + ar * Math.cos(a))} ${num(cy - ar * Math.sin(a))}` }));
  const mid = a / 2;
  out.push(s('text', { class: 'pl-circle-text', x: num(cx + (ar + 8) * Math.cos(mid)), y: num(cy - (ar + 8) * Math.sin(mid)), 'font-size': WAVE_FONT, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, 'θ'));
  // 半径(グラフの 1 本目の線と同じ色)と点
  out.push(line('pl-radius', cx, cy, px, py));
  out.push(s('circle', { class: 'pl-dot', cx: num(px), cy: num(py), r: 4 }));
  out.push(s('circle', { class: 'pl-dot', cx: num(at.pointX), cy: num(at.pointY), r: 4 }));
  const lx = px + 9 * Math.cos(c.angle);
  out.push(s('text', { class: 'pl-circle-label', x: num(lx), y: num(py - 9 * Math.sin(c.angle) - 2), 'font-size': WAVE_FONT, 'text-anchor': Math.cos(c.angle) < -0.3 ? 'end' : 'start' }, c.label ?? 'P'));
  return out;
}
