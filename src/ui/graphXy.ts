import type { Evaluation } from '../stages/evaluate';
import { readProbe, sampleUniform } from '../sim/probe';
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { niceTicks } from './graph';
import { appendDataLayer } from './graphClip';
import { XY_HALF_DEFAULT } from './labView';
import { xyAxes, xyPath } from './xyPath';
import type { XyAxis } from './xyPath';

// XY 表示(T98。実験室): 横 = 1 つ目の電圧、縦 = 2 つ目の電圧(電圧が 1 つなら 1 つ目の電流計 [mA]。T294)の折れ線。renderGraph の代わりに呼ぶ。
// 「縦横をそろえる」(T299。labView.xySquare)がオンなら、正方形の枠・同じ縮尺・固定の範囲 ±xyHalf で描き、盤のペンの絵を灰色で重ねる。

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
const XY_POINTS = 1000;
/** 盤にペンがあるときの点の数(T299。8 周でも角が欠けないように 1 周あたり 500 点) */
export const xyPoints = (penLoops: number | null | undefined): number => (penLoops ? Math.max(XY_POINTS, Math.round(500 * penLoops)) : XY_POINTS);

const fmtTick = (v: number): string => String(Number(v.toPrecision(3)));

/** 評価の軸 x・y の測定点を時間で等間隔にとった点の列(軸が選べない・シミュレーションなしなら null)。 */
function pathOf(ev: Evaluation | null | undefined, axes: { x: XyAxis; y: XyAxis } | null) {
  if (!ev?.sim || !axes) return null;
  const sim = ev.sim;
  const n = xyPoints(ev.penLoops);
  const take = (a: XyAxis): Float64Array => Float64Array.from(sampleUniform(sim.times, readProbe(sim, ev.probes[a.probe]), n), (v) => v * a.k);
  return xyPath(take(axes.x), take(axes.y), n);
}

const joinRange = (a: [number, number], b: [number, number] | undefined): [number, number] => (b ? [Math.min(a[0], b[0]), Math.max(a[1], b[1])] : a);

/** 目盛りの端まで広げた範囲と目盛り。 */
function axis(range: [number, number]): { lo: number; hi: number; ticks: number[] } {
  const ticks = niceTicks(range[0], range[1], 5);
  const lo = Math.min(range[0], ticks[0]);
  const hi = Math.max(range[1], ticks[ticks.length - 1]);
  return { lo, hi: hi > lo ? hi : lo + 1, ticks };
}

/** 縦横をそろえたときの軸(−half〜half。目盛りは範囲の中だけ)。 */
function fixedAxis(half: number): { lo: number; hi: number; ticks: number[] } {
  return { lo: -half, hi: half, ticks: niceTicks(-half, half, 5).filter((t) => Math.abs(t) <= half * (1 + 1e-9)) };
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
  const square = input.labView?.xySquare === true;
  const half = input.labView?.xyHalf ?? XY_HALF_DEFAULT;
  const xa = square ? fixedAxis(half) : axis(base ? joinRange(base.xRange, main && live ? live.xRange : undefined) : [-1, 1]);
  const ya = square ? fixedAxis(half) : axis(base ? joinRange(base.yRange, main && live ? live.yRange : undefined) : [-1, 1]);

  // 縦横をそろえるときは、描ける領域の中に一辺 = 短いほうの正方形を真ん中に置く
  const availW = W - MARGIN.left - MARGIN.right;
  const availH = H - MARGIN.top - MARGIN.bottom;
  const side = Math.max(1, Math.min(availW, availH));
  const x0 = square ? MARGIN.left + (availW - side) / 2 : MARGIN.left;
  const x1 = square ? x0 + side : W - MARGIN.right;
  const y1 = square ? MARGIN.top + (availH - side) / 2 : MARGIN.top;
  const y0 = square ? y1 + side : H - MARGIN.bottom;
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
    s('text', { class: 'g-unit', x: x1, y: y0 + MARGIN.bottom - 2, 'text-anchor': 'end' }, xName),
    s('text', { class: 'g-unit', x: x0 - 33, y: (y0 + y1) / 2, 'text-anchor': 'middle', transform: `rotate(-90 ${x0 - 33} ${(y0 + y1) / 2})` }, yName),
  );
  svg.append(grid);

  const toXy = (p: { points: [number, number][] }): Float64Array => {
    const xy = new Float64Array(p.points.length * 2);
    p.points.forEach(([px, py], i) => {
      xy[i * 2] = square ? Math.min(x1, Math.max(x0, X(px))) : X(px);
      xy[i * 2 + 1] = Math.min(y0, Math.max(y1, Y(py)));
    });
    return xy;
  };
  const toPoints = (xy: Float64Array): string => Array.from({ length: xy.length / 2 }, (_, i) => `${xy[i * 2].toFixed(1)},${xy[i * 2 + 1].toFixed(1)}`).join(' ');

  const path = main ? toXy(main) : new Float64Array(0);
  const layer: SVGElement = square ? appendDataLayer(svg, { x0, x1, y0, y1 }) : svg; // 縦横をそろえるときは線を枠で切る
  const picture = square ? (measured ?? input.live)?.penPicture : null;
  if (picture && picture.length >= 2) {
    const closed = [...picture, picture[0]];
    layer.append(s('polyline', { class: 'g-xy-pen', points: closed.map(([px, py]) => `${X(px).toFixed(1)},${Y(py).toFixed(1)}`).join(' ') }));
  }
  if (main && input.trace !== 'reserve') {
    layer.append(s('polyline', { class: `g-out probe-0${input.trace === 'ghost' ? ' ghost' : ''}`, points: toPoints(path) }));
  }
  if (live && input.trace !== 'reserve') layer.append(s('polyline', { class: 'g-live probe-0', points: toPoints(toXy(live)) }));

  svg.append(s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));
  if (picture && picture.length >= 1) svg.append(s('text', { class: 'g-xy-pen-note', x: x0 + 4, y: y0 - 4 }, '灰色 = ペンの絵'));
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
