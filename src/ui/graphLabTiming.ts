// 実験室のタイミングチャート(T387)。信号ごとに段を並べ、時間軸は共有、縦軸は段ごとに自動。
// 段の並び・縦の範囲・数字・0・1 の区間は labTimingModel.ts。論理のパズルの面のタイミングチャートは graphTiming.ts(別物)。
import { readProbe } from '../sim/probe';
import type { Evaluation } from '../stages/evaluate';
import { s } from './board/svg';
import type { GraphInput } from './graph';
import { niceTicks } from './graphAxis';
import { appendDataLayer } from './graphClip';
import { bandPolygon, outputBandPolygon } from './graphEnvelope';
import { seriesValueAt } from './graphGeometry';
import type { GraphGeometry } from './graphGeometry';
import { fmtTick, zoomTimeLabel } from './graphGrid';
import { envelopePoints, envSeries, rangeValues } from './graphLab';
import { appendLegend, placeLegend, standardLegendItems } from './graphLegend';
import type { LegendItem, StandardLegendLayout } from './graphLegend';
import { legendTop } from './graphLessonLegend';
import { appendBurnMark, burnMark, switchMarks } from './graphMarks';
import { tracePaths } from './graphPaths';
import { graphProbes } from './graphProbes';
import type { GraphProbes } from './graphProbes';
import type { Series, TimeWindow } from './graphRange';
import { appendScopeLines, scopeLegendItems, scopePaths, scopeTraces } from './graphScope';
import type { ScopeTrace } from './graphScope';
import { DEFAULT_LAB_VIEW, showBits, TIME_GRID, timeWindow } from './labView';
import { bitCells, bitRuns, fitAxisLabels, LAB_LANE, labLanes, labTimingMinHeight, laneAxisText, laneRange, laneReading } from './labTimingModel';
import type { AxisLabel, BitText, LabLane } from './labTimingModel';
import { scopeValues } from './scopeModel';

const LABEL_X = 4;
/** 段の名前と、その下の値の、段の中央からのずれ [px]。 */
const NAME_DY = -6;
const READ_DY = 7;
/** 0・1 の数字の下地の大きさ [px](区間の幅の下限 LAB_LANE.cell より小さく)。 */
const CHIP = { w: 14, h: 16 } as const;

interface Raw {
  times: ArrayLike<number>;
  values: ArrayLike<number>;
}

const bitChip = (x: number, y: number, text: BitText): SVGElement =>
  s('g', { class: `g-tm-cell tone-${text === '?' ? 'undecided' : 'plain'} kind-in` }, s('rect', { class: 'g-tm-chip', x: x - CHIP.w / 2, y: y - CHIP.h / 2, width: CHIP.w, height: CHIP.h, rx: 4 }), s('text', { class: 'g-tm-num', x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, text));

/** いまの回路の線を取れるか(graph.ts と同じ条件)。 */
const liveUsable = (input: GraphInput): boolean => input.live != null && input.live.sim != null && input.issues.length === 0 && input.live.judge?.short !== true;

interface Plan {
  probes: GraphProbes;
  lanes: LabLane[];
  /** 凡例で隠した段も数えた段の数。 */
  total: number;
  items: LegendItem[];
  legend: StandardLegendLayout;
}

/** 幅 W のときの段と凡例(高さを決めるときと描くときで同じものを使う)。 */
function planLanes(input: GraphInput, traces: readonly ScopeTrace[], W: number): Plan {
  const { stage, measured, live } = input;
  const probes = graphProbes({ stage, measured, live, view: input.labView, toggles: true });
  const liveOk = liveUsable(input);
  const items = standardLegendItems({
    lab: true,
    labBand: stage.labAudio === true,
    band: false,
    ripple: false,
    measured: measured !== null,
    live: liveOk,
    probeLabels: probes.out.desc.map((d) => d.label),
    liveToggle: input.onToggleLive && { hidden: input.hideLive === true, toggle: input.onToggleLive },
  }).concat(scopeLegendItems(traces, true, stage.labAudio === true));
  const has = { measured: measured !== null, live: liveOk && input.hideLive !== true };
  const shown = { hidden: () => false };
  return {
    probes,
    lanes: labLanes(probes, has, traces),
    total: labLanes({ out: { ...probes.out, ...shown }, live: { ...probes.live, ...shown } }, has, traces.map((t) => ({ ch: t.ch, hidden: false }))).length,
    items,
    legend: placeLegend(items, LABEL_X, W, 0, input.legendReserve ?? 0, true),
  };
}

/**
 * どの段も下限を割らないグラフ本体の高さ [px]。body は隠した段も数える(凡例で段を隠すと、本体は縮まず残りの段が高くなる)。
 * band は出している段だけ(狭い画面の帯の中でスクロールする高さ)。
 */
export function labTimingHeight(input: GraphInput, W: number): { body: number; band: number } {
  const { lanes, total, legend } = planLanes(input, scopeTraces(input.scopeLines, { t0: 0, t1: input.stage.durationS }, 2), W);
  return { body: labTimingMinHeight(total, legend.rows), band: labTimingMinHeight(lanes.length, legend.rows) };
}

/** 時間軸の線の x と、数字(最後の数字に単位)。拡大中は波形と同じ 10 目盛りで、数字は両端と中央。 */
function timeAxis(win: TimeWindow, div: number | null, inMs: boolean, xAt: (t: number) => number, x1: number): { lines: number[]; labels: AxisLabel[] } {
  const unit = inMs ? ' ms' : ' s';
  if (div !== null) {
    const at = (i: number): number => win.t0 + ((win.t1 - win.t0) * i) / TIME_GRID;
    const label = (i: number, anchor: AxisLabel['anchor'], tail = ''): AxisLabel => ({ x: xAt(at(i)), text: zoomTimeLabel(at(i), div, inMs) + tail, anchor });
    return {
      lines: Array.from({ length: TIME_GRID - 1 }, (_, i) => xAt(at(i + 1))),
      labels: [label(0, 'start'), label(TIME_GRID / 2, 'middle'), label(TIME_GRID, 'end', unit)],
    };
  }
  const ticks = niceTicks(win.t0, win.t1, 5);
  return {
    lines: ticks.map(xAt),
    labels: ticks.map((t, i) => {
      const last = i === ticks.length - 1;
      return { x: xAt(t), text: fmtTick(inMs ? t * 1000 : t) + (last ? unit : ''), anchor: last && xAt(t) > x1 - 12 ? 'end' : 'middle' };
    }),
  };
}

/** 段に分けたグラフを svg に描く。geometry.paths は測定点の順(隠した段は空)、valueAt は測定点のあとに CH1・CH2。 */
export function renderLabTimingGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, measured, issues } = input;
  const view = input.labView ?? DEFAULT_LAB_VIEW;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const reserve = input.trace === 'reserve';
  const ghost = input.trace === 'ghost';
  const bands = stage.labAudio === true; // 音響モード(T270)の出力は塗りつぶし。点の読みは出さない
  const zoomed = view.time !== null && !reserve; // 演出の間は全体(波形と同じ)
  const win = zoomed ? timeWindow(view, stage.durationS) : { t0: 0, t1: stage.durationS };
  const x0 = LAB_LANE.label + 2;
  const x1 = W - LAB_LANE.right;
  const cols = Math.max(2, Math.round(x1 - x0));
  const traces = scopeTraces(input.scopeLines, win, cols, cols);
  const { probes, lanes, items, legend } = planLanes(input, traces, W);

  // 段の割り付け(等分。下限を割るときは高さのほうを広げてもらう)
  const top = legendTop(legend.rows);
  const laneH = Math.max(LAB_LANE.min, (H - top - LAB_LANE.axis) / Math.max(1, lanes.length));
  const bottom = top + laneH * Math.max(1, lanes.length);
  const topOf = (i: number): number => top + laneH * i;
  const XT = (t: number): number => x0 + ((x1 - x0) * (t - win.t0)) / Math.max(1e-12, win.t1 - win.t0);
  const XS = (series: Series, i: number): number => XT(series.t0 + ((series.t1 - series.t0) * i) / Math.max(1, series.values.length - 1));

  // 段ごとの線と縦の範囲
  const rawOf = (ev: Evaluation | null | undefined, p: number | null): Raw | null => {
    const probe = p === null ? undefined : ev?.probes[p];
    return ev?.sim && probe ? { times: ev.sim.times, values: readProbe(ev.sim, probe) } : null;
  };
  const rawScope = (l: LabLane): Raw | null => {
    const line = input.scopeLines?.find((x) => x.ch === l.ch);
    const values = line ? scopeValues(line.evaluation, line.point) : null;
    return line?.evaluation.sim && values ? { times: line.evaluation.sim.times, values } : null;
  };
  const seriesOf = (raw: Raw | null): Series | null => (raw ? envSeries(raw.times, raw.values, win, cols) : null);
  const traceOf = (l: LabLane): ScopeTrace | null => traces.find((t) => t.ch === l.ch) ?? null;
  const drawn = lanes.map((l) => {
    const out = l.ch === null ? rawOf(measured, l.out) : null;
    const now = liveUsable(input) && input.hideLive !== true ? rawOf(input.live, l.live) : null;
    return {
      solid: l.ch === null ? seriesOf(out) : (traceOf(l)?.series ?? null),
      live: seriesOf(now),
      // 0・1 は強く見えている線から読む(出力のままなら出力、盤を変えたあとは「いまの回路」、隠していれば直前の出力)
      raw: l.ch !== null ? rawScope(l) : ghost ? (now ?? out) : (out ?? now),
    };
  });
  const bits = showBits(view, input.board);
  const ranges = drawn.map((d, i) => laneRange([d.solid, d.live].flatMap((x) => (x ? rangeValues(x) : [])), lanes[i].kind, bits));
  const yIn = (i: number) => (v: number): number => {
    const { lo, hi } = ranges[i];
    return topOf(i + 1) - LAB_LANE.pad - ((laneH - 2 * LAB_LANE.pad) * (v - lo)) / (hi - lo);
  };

  // 0・1 の区間(電圧の段だけ。演出中は出さない)
  const logic = bits && !reserve ? drawn.flatMap((d, i) => (lanes[i].kind === 'voltage' && d.raw ? [{ i, raw: d.raw }] : [])) : [];
  const cells = bitCells(logic.map((e) => bitRuns(e.raw.times, e.raw.values, win)), win, (LAB_LANE.cell * (win.t1 - win.t0)) / Math.max(1, x1 - x0));
  if (logic.length > 0) cells.spans.forEach((sp, k) => { if (k % 2 === 1) svg.append(s('rect', { class: 'g-tm-band', x: XT(sp.t0), y: top, width: XT(sp.t1) - XT(sp.t0), height: bottom - top })); });

  // 縦の格子と、段の境の線
  const axis = timeAxis(win, zoomed ? (view.time?.div ?? null) : null, stage.durationS < 1, XT, x1);
  svg.append(s('g', { class: 'g-grid' }, ...axis.lines.map((x) => s('line', { class: `g-line v${zoomed ? ' div' : ''}`, x1: x, x2: x, y1: top, y2: bottom }))));
  for (let i = 1; i < lanes.length; i++) svg.append(s('line', { class: 'g-tm-lane', x1: x0, x2: x1, y1: topOf(i), y2: topOf(i) }));

  // 線(class は波形のグラフと同じ)
  const data = appendDataLayer(svg, { x0, x1, y0: bottom, y1: top });
  lanes.forEach((l, i) => {
    const y = yIn(i);
    const pts = (series: Series): string[] => envelopePoints(series, (k) => XS(series, k), y) ?? [];
    const { solid, live } = drawn[i];
    const trace = traceOf(l);
    if (trace && !reserve) appendScopeLines(data, [trace], pts, bands ? (series, cls) => bandPolygon(series, cls, XS, y) : undefined);
    else if (solid && !trace && !reserve) data.append((bands ? outputBandPolygon(solid, l.probe, XS, y) : null) ?? s('polyline', { class: `g-out probe-${l.probe}${ghost ? ' ghost' : ''}`, points: pts(solid).join(' ') }));
    if (live) data.append(s('polyline', { class: `g-live probe-${l.probe}`, points: pts(live).join(' ') }));
  });

  // スイッチの時刻(点線だけ)と焼けた印は全段を通す
  const marks = switchMarks(stage, input.board);
  for (const m of marks) {
    const x = XT(m.t);
    if (x >= x0 && x <= x1) svg.append(s('line', { class: 'g-switch', x1: x, x2: x, y1: top, y2: bottom }));
  }
  const burn = measured && !ghost ? burnMark(measured.burned) : null;
  if (burn) appendBurnMark(svg, burn, { xAt: XT, x0, x1, y0: bottom, y1: top, switches: [], textUp: laneH / 2 - 3 }); // 一番下の段の中ほど(0 や最大の線に重ねない)
  svg.append(s('rect', { class: 'g-frame', x: x0, y: top, width: x1 - x0, height: bottom - top }));
  cells.cells.forEach((list, k) => {
    const y = topOf(logic[k].i) + laneH / 2;
    for (const c of list) svg.append(bitChip(XT(c.t), y, c.text)); // 点線の上に出す
  });

  // 左の札: 名前と、縦軸の最大・最小
  const tall = laneH >= LAB_LANE.read;
  const lift = Math.min(4, Math.max(0, 21 - laneH / 2)); // 値を出せる中でも低い段では、名前と値を上げて最小の数字から離す
  const midOf = (i: number): number => topOf(i) + laneH / 2 - (tall ? lift : 0);
  lanes.forEach((l, i) => {
    const cy = midOf(i);
    const text = laneAxisText(ranges[i], l.kind);
    const tick = (y: number, body: string): SVGElement => s('text', { class: 'g-tick g-tm-axis', x: x0 - 3, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, body);
    svg.append(
      s('text', { class: `g-tm-label ${l.ch === null ? `c-probe-${l.probe}` : `c-ch${l.ch + 1}`}`, x: LABEL_X, y: tall ? cy + NAME_DY : cy, 'text-anchor': 'start', 'dominant-baseline': 'central' }, l.name),
      tick(topOf(i) + 8, text.hi),
      tick(topOf(i + 1) - 6, text.lo),
    );
  });
  for (const l of fitAxisLabels(axis.labels)) svg.append(s('text', { class: 'g-tick', x: l.x, y: bottom + 12, 'text-anchor': l.anchor }, l.text));
  if (issues.length > 0) svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (top + bottom) / 2, 'text-anchor': 'middle' }, issues[0]));
  const onToggle = input.onToggleProbe;
  appendLegend(svg, items, LABEL_X, W, 0, input.legendReserve ?? 0, { hidden: probes.out.hidden, toggle: onToggle && ((p) => onToggle(p, probes.out.current(p))) }, legend);

  // 座標: 測定点 p・CH c → 段
  const count = measured ? probes.out.desc.length : 0;
  const laneOf = (p: number): number => lanes.findIndex((l) => (p < count ? l.out === p : l.ch === p - count));
  const eps = (win.t1 - win.t0) * 1e-6;
  return {
    kind: 'timing',
    n: cols,
    paths: tracePaths({
      outputs: Array.from({ length: count }, (_, p) => drawn[laneOf(p)]?.solid ?? { ...win, values: new Float64Array(0) }),
      hidden: (p) => laneOf(p) < 0,
      xs: XS,
      yc: (p) => yIn(laneOf(p)),
      envelope: false,
    }),
    scopePaths: reserve ? lanes.flatMap((l, i) => { const t = traceOf(l); return t ? scopePaths([t], XS, yIn(i)) : []; }) : undefined,
    xAt: XT,
    box: { x0, x1, y0: bottom, y1: top },
    win,
    yAt: () => top, // 縦軸は段ごとなので、水平カーソルは出さない(kind で決まる)
    vAt: () => 0,
    valueAt: (p, t) => {
      const i = laneOf(p);
      const series = drawn[i]?.solid;
      if (!series || reserve || bands || t < win.t0 - eps || t > win.t1 + eps) return null;
      const v = seriesValueAt(series, Math.min(series.t1, Math.max(series.t0, t))); // 点は列の中央なので、両端の半列は端の値
      return v === null ? null : laneReading(v, lanes[i].kind);
    },
    readouts: tall
      ? lanes.flatMap((l, i) => (l.ch === null && l.out === null ? [] : [{ x: LABEL_X, y: midOf(i) + READ_DY, p: l.ch === null ? l.probe : count + l.ch, cls: l.ch === null ? `probe-${l.probe}` : `ch-${l.ch + 1}` }]))
      : undefined,
  };
}
