import type { Evaluation } from '../stages/evaluate';
import type { IvCurve } from '../sim/tracer';
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { niceTicks } from './graph';
import { appendDataLayer } from './graphClip';
import { textWidth } from './graphLegend';

// I-V 表示(T293。実験室のカーブトレーサー): 横 = 電圧 [V]、縦 = 電流 [mA]。XY(graphXy.ts)と同じ作りで、
// 盤のトレーサーが掃いた線(Evaluation.ivCurves)を描く。2 端子は 1 本、トランジスタは 5 本(段の札つき)。

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
/** 1 本の線の点の数の上限 */
export const IV_POINTS = 1000;
/** 札と線の右の端の間 [px] */
const TAG_GAP = 4;

const fmtTick = (v: number): string => String(Number(v.toPrecision(3)));

/** 画面に描く線 1 本。baseAmps = ベース電流(2 端子は null)、pts = [電圧 V, 電流 mA] */
interface Line {
  baseAmps: number | null;
  pts: [number, number][];
}

/** 線の点を max 点まで等間隔に間引く(最初と最後は残す)。電流は mA にする。有限でない点は捨てる。 */
export function thinCurve(curve: IvCurve, max = IV_POINTS): [number, number][] {
  const n = Math.min(curve.v.length, curve.i.length);
  const m = Math.min(n, Math.max(1, Math.floor(max)));
  const pts: [number, number][] = [];
  for (let k = 0; k < m; k++) {
    const j = m > 1 ? Math.round((k * (n - 1)) / (m - 1)) : 0;
    const v = curve.v[j];
    const i = curve.i[j] * 1000;
    if (Number.isFinite(v) && Number.isFinite(i)) pts.push([v, i]);
  }
  return pts;
}

const linesOf = (ev: Evaluation | null | undefined): Line[] | null => ev?.ivCurves?.map((c) => ({ baseAmps: c.baseAmps, pts: thinCurve(c) })) ?? null;

interface Axis {
  lo: number;
  hi: number;
  ticks: number[];
}

/** 値の範囲に余白(幅の 5%)を足し、目盛りの端まで広げる。floor0 なら下端は 0(0 未満は枠で切る)。 */
function axisOf(lo: number, hi: number, floor0 = false): Axis {
  let a = lo;
  let b = hi;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) [a, b] = [-1, 1];
  if (floor0) {
    a = 0;
    b = b > 0 ? b * 1.05 : 1;
  } else if (b - a < 1e-12) {
    a -= 0.5;
    b += 0.5;
  } else {
    const pad = (b - a) * 0.05;
    a -= pad;
    b += pad;
  }
  const ticks = niceTicks(a, b, 5);
  return { lo: Math.min(a, ticks[0] ?? a), hi: Math.max(b, ticks[ticks.length - 1] ?? b), ticks };
}

/** I-V のグラフを svg に描く。geometry.paths は測った線ごとの点の列(1 回目の演出の輝点と、再生の丸が使う。時刻の線はない)。 */
export function renderIvGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { measured } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const main = linesOf(measured);
  const lv = input.live;
  const live = lv && !input.hideLive && input.issues.length === 0 && lv.judge?.short !== true ? linesOf(lv) : null;
  const shown = [...(main ?? []), ...(live ?? [])];
  const npn = (main ?? live ?? []).some((l) => l.baseAmps !== null);

  let xLo = Infinity;
  let xHi = -Infinity;
  let yLo = Infinity;
  let yHi = -Infinity;
  for (const l of shown) {
    for (const [v, i] of l.pts) {
      xLo = Math.min(xLo, v);
      xHi = Math.max(xHi, v);
      yLo = Math.min(yLo, i);
      yHi = Math.max(yHi, i);
    }
  }
  const xa = axisOf(xLo, xHi);
  const ya = axisOf(yLo, yHi, npn);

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
  grid.append(
    s('text', { class: 'g-unit', x: x1, y: H - 2, 'text-anchor': 'end' }, '電圧 [V]'),
    s('text', { class: 'g-unit', x: 9, y: (y0 + y1) / 2, 'text-anchor': 'middle', transform: `rotate(-90 9 ${(y0 + y1) / 2})` }, '電流 [mA]'),
  );
  svg.append(grid);

  const toPoints = (pts: [number, number][]): string => pts.map(([v, i]) => `${X(v).toFixed(1)},${Y(i).toFixed(1)}`).join(' ');
  const box = { x0, x1, y0, y1 };
  // 演出と再生の丸が使う線(画面の座標。y は枠に収める。測った線だけ)
  const toXy = (pts: [number, number][]): Float64Array => {
    const xy = new Float64Array(pts.length * 2);
    pts.forEach(([v, i], k) => {
      xy[k * 2] = X(v);
      xy[k * 2 + 1] = Math.min(y0, Math.max(y1, Y(i)));
    });
    return xy;
  };
  const paths = main ? main.map((l) => toXy(l.pts)) : [];
  const data = appendDataLayer(svg, box); // 枠の外(縦軸の下端より下の負の電流)は切る
  const drawn = input.trace !== 'reserve';
  if (live && drawn) for (const l of live) data.append(s('polyline', { class: 'g-live probe-0', points: toPoints(l.pts) }));
  if (main && drawn) {
    const ghost = input.trace === 'ghost' ? ' ghost' : '';
    main.forEach((l, k) => {
      const cls = l.baseAmps === null ? 'g-out probe-0' : `g-out g-iv step-${k}`;
      data.append(s('polyline', { class: cls + ghost, points: toPoints(l.pts) }));
    });
  }

  svg.append(s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));

  // トランジスタの線の札(いちばん大きい電圧の点の右。枠からはみ出すなら枠の内側の左へ寄せる)
  if (main && drawn) {
    for (const l of main) {
      if (l.baseAmps === null || l.pts.length === 0) continue;
      const end = l.pts.reduce((a, p) => (p[0] > a[0] ? p : a));
      const label = `${Number((l.baseAmps * 1e6).toPrecision(3))} µA`;
      const px = X(end[0]);
      const py = Y(end[1]);
      const outside = px + TAG_GAP + textWidth(label) > x1;
      svg.append(
        outside
          ? s('text', { class: 'g-iv-tag', x: px - TAG_GAP, y: py - 4, 'text-anchor': 'end' }, label)
          : s('text', { class: 'g-iv-tag', x: px + TAG_GAP, y: py, 'text-anchor': 'start', 'dominant-baseline': 'central' }, label),
      );
    }
  }

  if (input.issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, input.issues[0]));
  }

  return {
    n: paths.reduce((m, p) => Math.max(m, p.length / 2), 0),
    paths,
    pathClasses: main?.map((l, k) => (l.baseAmps === null ? '' : `g-iv step-${k}`)),
    xAt: () => x0,
    kind: 'iv',
    box,
    yRange: { lo: ya.lo, hi: ya.hi },
    yAt: (v) => Y(v),
    vAt: (y) => ya.lo + ((y0 - y) * (ya.hi - ya.lo)) / (y0 - y1),
  };
}
