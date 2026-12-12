import type { Evaluation } from '../stages/evaluate';
import { readProbe, sampleUniform } from '../sim/probe';
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { niceTicks } from './graph';
import { xyAxes, xyPath } from './xyPath';
import type { XyAxis } from './xyPath';

// XY 表示(T98。実験室): 横 = 1 つ目の電圧、縦 = 2 つ目の電圧(電圧が 1 つなら 1 つ目の電流計 [mA]。T294)の折れ線。renderGraph の代わりに呼ぶ。

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
const XY_POINTS = 1000;

const fmtTick = (v: number): string => String(Number(v.toPrecision(3)));

/** 評価の軸 x・y の測定点を時間で等間隔にとった点の列(軸が選べない・シミュレーションなしなら null)。 */
function pathOf(ev: Evaluation | null | undefined, axes: { x: XyAxis; y: XyAxis } | null) {
  if (!ev?.sim || !axes) return null;
  const sim = ev.sim;
  const take = (a: XyAxis): Float64Array => Float64Array.from(sampleUniform(sim.times, readProbe(sim, ev.probes[a.probe]), XY_POINTS), (v) => v * a.k);
  return xyPath(take(axes.x), take(axes.y), XY_POINTS);
}

const joinRange = (a: [number, number], b: [number, number] | undefined): [number, number] => (b ? [Math.min(a[0], b[0]), Math.max(a[1], b[1])] : a);

/** 目盛りの端まで広げた範囲と目盛り。 */
function axis(range: [number, number]): { lo: number; hi: number; ticks: number[] } {
  const ticks = niceTicks(range[0], range[1], 5);
  const lo = Math.min(range[0], ticks[0]);
  const hi = Math.max(range[1], ticks[ticks.length - 1]);
  return { lo, hi: hi > lo ? hi : lo + 1, ticks };
}

/** XY のグラフを svg に描く。geometry.paths[0] は測定の点の列(演出と丸のため。測定がなければ空)。 */
export function renderXyGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { measured } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const axesOf = (ev: Evaluation | null | undefined) => xyAxes(ev?.probes ?? []);
  const axes = axesOf(measured) ?? axesOf(input.live);
  const labels = (measured ?? input.live)?.probeLabels ?? [];
  const nameOf = (p: number): string => labels[p] ?? `OUT${p + 1}`;

  const main = pathOf(measured, axesOf(measured));
  const lv = input.live;
  const live = lv && !input.hideLive && input.issues.length === 0 && lv.judge?.short !== true ? pathOf(lv, axesOf(lv)) : null;
  const base = main ?? live;
  const xa = axis(base ? joinRange(base.xRange, main && live ? live.xRange : undefined) : [-1, 1]);
  const ya = axis(base ? joinRange(base.yRange, main && live ? live.yRange : undefined) : [-1, 1]);

  const x0 = MARGIN.left;
  const x1 = W - MARGIN.right;
  const y0 = H - MARGIN.bottom;
  const y1 = MARGIN.top;
  const X = (v: number): number => x0 + ((x1 - x0) * (v - xa.lo)) / (xa.hi - xa.lo);
  const Y = (v: number): number => y0 - ((y0 - y1) * (v - ya.lo)) / (ya.hi - ya.lo);

  const grid = s('g', { class: 'g-grid' });
  for (const t of ya.ticks) {
    const y = Y(t);
    grid.append(
      s('line', { class: t === 0 ? 'g-zero' : 'g-line', x1: x0, x2: x1, y1: y, y2: y }),
      s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, fmtTick(t)),
    );
  }
  for (const t of xa.ticks) {
    const x = X(t);
    grid.append(
      s('line', { class: t === 0 ? 'g-zero v' : 'g-line v', x1: x, x2: x, y1, y2: y0 }),
      s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': 'middle' }, fmtTick(t)),
    );
  }
  const xName = `${nameOf(axes?.x.probe ?? 0)} [${axes?.x.unit ?? 'V'}]`;
  const yName = `${nameOf(axes?.y.probe ?? 1)} [${axes?.y.unit ?? 'V'}]`;
  grid.append(
    s('text', { class: 'g-unit', x: x1, y: H - 2, 'text-anchor': 'end' }, xName),
    s('text', { class: 'g-unit', x: 9, y: (y0 + y1) / 2, 'text-anchor': 'middle', transform: `rotate(-90 9 ${(y0 + y1) / 2})` }, yName),
  );
  svg.append(grid);

  const toXy = (p: { points: [number, number][] }): Float64Array => {
    const xy = new Float64Array(p.points.length * 2);
    p.points.forEach(([px, py], i) => {
      xy[i * 2] = X(px);
      xy[i * 2 + 1] = Math.min(y0, Math.max(y1, Y(py)));
    });
    return xy;
  };
  const toPoints = (xy: Float64Array): string => Array.from({ length: xy.length / 2 }, (_, i) => `${xy[i * 2].toFixed(1)},${xy[i * 2 + 1].toFixed(1)}`).join(' ');

  const path = main ? toXy(main) : new Float64Array(0);
  if (main && input.trace !== 'reserve') {
    svg.append(s('polyline', { class: `g-out probe-0${input.trace === 'ghost' ? ' ghost' : ''}`, points: toPoints(path) }));
  }
  if (live && input.trace !== 'reserve') svg.append(s('polyline', { class: 'g-live probe-0', points: toPoints(toXy(live)) }));

  svg.append(s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));
  if (input.issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, input.issues[0]));
  }

  return {
    n: path.length / 2,
    paths: main ? [path] : [],
    xAt: () => x0,
    kind: 'xy',
    box: { x0, x1, y0, y1 },
    yAt: (v) => y0 - (y0 - y1) * 0.5 - v,
    vAt: (y) => y0 - (y0 - y1) * 0.5 - y,
  };
}
