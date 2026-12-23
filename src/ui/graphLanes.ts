// 測定点が 3 つ以上の波形の面のグラフ(T377)。OUT ごとの段を縦に並べ、縦軸の範囲と時間軸は全段で共有する。
// 対象の判定と段の割り付けは laneModel.ts。
import { ENVELOPE_BINS, windowStartIndex } from '../judge/judge';
import { s } from './board/svg';
import type { GraphInput } from './graph';
import { axisUnit, autoRange, kindsOf } from './graphAxes';
import { bandHalfWidth, niceTicks } from './graphAxis';
import { appendDataLayer } from './graphClip';
import { appendClipMarks } from './graphClipMarks';
import { seriesValueAt } from './graphGeometry';
import type { GraphGeometry } from './graphGeometry';
import { fmtTick } from './graphGrid';
import { inputOutlines } from './graphInput';
import { envelopePoints, rangeValues, traceSeries } from './graphLab';
import { leftRange } from './graphLeftRange';
import { appendLegend, placeLegend, standardLegendItems } from './graphLegend';
import { legendTop } from './graphLessonLegend';
import { appendBurnMark, burnMark, switchMarks } from './graphMarks';
import { tracePaths } from './graphPaths';
import { splitOutputs } from './graphPrevious';
import { clipSeries } from './graphRange';
import type { Series } from './graphRange';
import { appendScopeLines, scopeLegendItems, scopePaths, scopeRangeSeries, scopeTraces } from './graphScope';
import { voltToY, yToVolt } from './labView';
import { laneBoxes, laneOrder, LANE_LAYOUT } from './laneModel';
import { canViewPuzzle } from './puzzleView';

/** 縦軸の数字(最大と最小)を出す段の高さの下限と、名前の下に値の読みを置く高さの下限 [px]。 */
const TICK_LANE = 26;
const READ_LANE = 34;
/** 名前と値の読みの、段の中央からのずれ [px]。 */
const NAME_DY = -6;
const READ_DY = 7;
const LABEL_X = 4;

const minMax = (series: Series | undefined): { lo: number; hi: number } => {
  let lo = Infinity;
  let hi = -Infinity;
  for (const values of series ? rangeValues(series) : []) {
    for (let i = 0; i < values.length; i++) {
      lo = Math.min(lo, values[i]);
      hi = Math.max(hi, values[i]);
    }
  }
  return { lo, hi };
};

/** 段に分けたグラフを svg に描く。geometry.paths・valueAt は測定点の順、yAt・vAt は一番上の段。 */
export function renderLaneGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, target, issues } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const d = stage.durationS;
  const win = { t0: 0, t1: d };
  const reserve = input.trace === 'reserve';
  const unit = axisUnit(kindsOf(stage), 'left');
  const k = unit.scale;
  const N = target.samples[0]?.length ?? 200;
  const fromS = stage.judge.fromS !== undefined && stage.judge.fromS > 0 ? stage.judge.fromS : null;
  const bandFrom = windowStartIndex(N, d, stage.judge.fromS);
  const tolerance = stage.judge.type === 'waveform' ? stage.judge.tolerance : 0;
  const halves = target.samples.map((t) => bandHalfWidth(t.subarray(bandFrom), tolerance));

  // 線の点列(取り方・出し分けは graph.ts と同じ)
  const banded = stage.fastWave === true;
  const envCols = banded ? ENVELOPE_BINS : null;
  const trace = { durationS: d, points: N, win, judgeZoom: false, judgePoints: N, envCols };
  const targets: Series[] = target.samples.map((values) => ({ ...win, values }));
  const { main, prev } = splitOutputs({ legacy: false, trace: input.trace, measured: input.measured });
  const outputs = main?.sim ? traceSeries(main.sim, main.probes, trace) : [];
  const prevs = prev?.sim && input.hidePrevious !== true ? traceSeries(prev.sim, prev.probes, trace) : [];
  const lv = input.live;
  const liveOk = lv != null && lv.sim != null && issues.length === 0 && lv.judge?.short !== true;
  const lives = lv?.sim && liveOk && input.hideLive !== true ? traceSeries(lv.sim, lv.probes, trace) : [];
  const scopes = scopeTraces(input.scopeLines, win, N, envCols);
  const inp = input.inputLine;
  const inputs = inp && !inp.hidden ? [inp.band.hi, inp.band.lo] : [];

  // 縦軸の範囲(全段で同じ。電圧の拡大 > 自動)
  const shown = [...outputs, ...prevs, ...lives, ...inputs, ...scopeRangeSeries(scopes)].flatMap(rangeValues);
  const { lo, hi, ticks, clip } = leftRange({
    judge: null,
    view: canViewPuzzle(stage) && input.labView?.volt ? input.labView : undefined,
    shown,
    k,
    clipMarks: false,
    auto: () => autoRange({ k, targets: target.samples, halves, bandFrom, base: null, ripple: null, outputs: shown }),
  });

  // 凡例(左の札の列の上から始める。入りきらなければ折り返す)
  const tv = input.targetView;
  const items = standardLegendItems({
    lab: false,
    band: true,
    ripple: false,
    measured: main !== null,
    previous: prev !== null,
    live: liveOk,
    probeLabels: [],
    togglePrev: input.onTogglePrevious !== undefined,
    liveToggle: input.onToggleLive && { hidden: input.hideLive === true, toggle: input.onToggleLive },
    inputToggle: inp && { hidden: inp.hidden, toggle: inp.toggle },
    targetToggle: tv && { hidden: tv.targetHidden, toggle: tv.toggleTarget },
    bandToggle: tv && { hidden: tv.bandHidden, toggle: tv.toggleBand },
  }).concat(scopeLegendItems(scopes));
  const legendLeft = input.legendLeft ?? 0;
  const legendReserve = input.legendReserve ?? 0;
  const legend = placeLegend(items, LABEL_X, W, legendLeft, legendReserve, true);

  const order = laneOrder(stage);
  const boxes = laneBoxes(order.length, H, legendTop(legend.rows));
  const x0 = LANE_LAYOUT.label + 2;
  const x1 = W - LANE_LAYOUT.right;
  const y1 = boxes[0].top;
  const y0 = boxes[boxes.length - 1].bottom;
  const laneH = boxes[0].bottom - boxes[0].top;
  const XT = (t: number): number => x0 + ((x1 - x0) * t) / d;
  const XS = (series: Series, i: number): number => XT(series.t0 + ((series.t1 - series.t0) * i) / Math.max(1, series.values.length - 1));
  /** 段 i の、内部値 → y(段の外にも出る。線は段の枠で切る)と、段の端に張り付ける y。 */
  const yIn = (i: number) => (v: number): number => voltToY(v * k, boxes[i].bottom, boxes[i].top, lo, hi);
  const ycIn = (i: number) => (v: number): number => Math.min(boxes[i].bottom, Math.max(boxes[i].top, yIn(i)(v)));
  const pts = (series: Series, y: (v: number) => number, offset = 0): string =>
    (envelopePoints(series, (i) => XS(series, i), y) ?? Array.from({ length: series.values.length }, (_, i) => `${XS(series, i).toFixed(1)},${y(series.values[i] + offset).toFixed(1)}`)).join(' ');

  const times = niceTicks(0, d, 5);
  const marks = switchMarks(stage, input.board);
  const laneOf = (p: number): number => order.indexOf(p);
  order.forEach((p, i) => {
    const { top, bottom } = boxes[i];
    const y = yIn(i);
    const yc = ycIn(i);
    const grid = s('g', { class: 'g-grid' }, ...times.map((t) => s('line', { class: 'g-line v', x1: XT(t), x2: XT(t), y1: top, y2: bottom })));
    if (lo <= 0 && hi >= 0) grid.append(s('line', { class: 'g-zero', x1: x0, x2: x1, y1: y(0), y2: y(0) }));
    svg.append(grid);

    // 重ね順は graph.ts と同じ: 直前の出力 → 判定しない区間 → 帯 → 目標 → 出力 → オシロ・入力 → 試しの線
    const data = appendDataLayer(svg, { x0, x1, y0: bottom, y1: top });
    const line = (cls: string, series: Series | undefined, yy: (v: number) => number): void => {
      if (series) data.append(s('polyline', { class: `${cls} probe-${p}`, points: pts(series, yy) }));
    };
    line('g-prev', prevs[p], yc);
    if (fromS !== null) data.append(s('rect', { class: 'g-skip', x: x0, y: top, width: Math.max(0, Math.min(x1, XT(fromS)) - x0), height: bottom - top }));
    if (tv?.bandHidden !== true) {
      const b = bandFrom > 0 ? clipSeries(target.samples[p], d, fromS ?? 0) : targets[p];
      const lower = pts(b, y, -halves[p]).split(' ').reverse().join(' ');
      data.append(s('polygon', { class: `g-band probe-${p}`, points: `${pts(b, y, halves[p])} ${lower}` }));
    }
    if (tv?.targetHidden !== true) line('g-target', targets[p], y);
    if (!reserve) line('g-out', outputs[p], yc);
    const shared = s('g', { class: 'g-lane-shared' }); // どの段にも同じ線(しきい値と比べるため)なので薄く
    if (!reserve) appendScopeLines(shared, scopes, (series) => [pts(series, yc)]);
    if (inp && !inp.hidden) shared.append(...inputOutlines(inp.band, (series) => [pts(series, y)]));
    data.append(shared);
    line('g-live', lives[p], yc);

    svg.append(s('rect', { class: 'g-frame', x: x0, y: top, width: x1 - x0, height: bottom - top }));
    // 縦軸を切ったときの札は、はみ出した段だけに出す
    const ranges = [minMax(outputs[p]), minMax(lives[p])];
    const over = clip.over !== null ? Math.max(...ranges.map((r) => r.hi)) * k : -Infinity;
    const under = clip.under !== null ? Math.min(...ranges.map((r) => r.lo)) * k : Infinity;
    appendClipMarks(svg, [{ clip: { over: over > hi ? over : null, under: under < lo ? under : null }, scale: k, unitKey: unit.label === 'mA' ? 'mA' : 'V', dy: 0 }], { x1, y0: bottom, y1: top });

    // 左の札: OUT の名前と、縦軸の最大・最小(単位は一番上の段の 2 つの数字の間に出す)
    const cy = (top + bottom) / 2;
    svg.append(s('text', { class: `g-tm-label c-probe-${p}`, x: LABEL_X, y: laneH >= READ_LANE ? cy + NAME_DY : cy, 'text-anchor': 'start', 'dominant-baseline': 'central' }, stage.probes[p].label ?? `OUT${p + 1}`));
    if (laneH < TICK_LANE) return;
    const tick = (v: number, text: string): SVGElement =>
      s('text', { class: 'g-tick', x: x0 - 4, y: Math.min(bottom - 5, Math.max(top + 5, y(v / k))), 'text-anchor': 'end', 'dominant-baseline': 'central' }, text);
    const max = ticks[ticks.length - 1];
    svg.append(tick(max, fmtTick(max)), tick(ticks[0], fmtTick(ticks[0])));
    if (i === 0) svg.append(s('text', { class: 'g-unit', x: x0 - 4, y: cy, 'text-anchor': 'end', 'dominant-baseline': 'central' }, unit.label));
  });

  // 時間軸は一番下に 1 本(単位は最後の数字に付ける)。スイッチ・焼けた時刻の線は全段を通す
  times.forEach((t, i) => {
    const last = i === times.length - 1;
    svg.append(s('text', { class: 'g-tick', x: XT(t), y: y0 + 12, 'text-anchor': last && XT(t) > x1 - 12 ? 'end' : 'middle' }, last ? `${fmtTick(t)} s` : fmtTick(t)));
  });
  for (const m of marks) {
    const x = XT(m.t);
    if (x < x0 || x > x1) continue;
    const nearRight = x > x1 - 60;
    svg.append(s('line', { class: 'g-switch', x1: x, x2: x, y1, y2: y0 }), s('text', { class: 'g-switch-text', x: nearRight ? x - 3 : x + 3, y: y0 - 4, 'text-anchor': nearRight ? 'end' : 'start' }, m.label));
  }
  const burn = main ? burnMark(main.burned) : null;
  if (burn) appendBurnMark(svg, burn, { xAt: XT, x0, x1, y0, y1, switches: marks });
  if (issues.length > 0) svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, issues[0]));
  appendLegend(svg, items, LABEL_X, W, legendLeft, legendReserve, input.onTogglePrevious && { hidden: () => input.hidePrevious === true, toggle: input.onTogglePrevious }, legend);

  const paths = tracePaths({ outputs, hidden: () => false, xs: XS, yc: (p) => ycIn(laneOf(p)), envelope: banded });
  return {
    n: outputs[0] ? outputs[0].values.length * (banded ? 2 : 1) : N,
    paths,
    scopePaths: reserve ? order.flatMap((_, i) => scopePaths(scopes, XS, ycIn(i)).map((sp) => ({ ...sp, cls: `${sp.cls} in-lane` }))) : undefined,
    xAt: XT,
    box: { x0, x1, y0, y1 },
    win,
    yRange: { lo, hi },
    yAt: (v) => voltToY(v, boxes[0].bottom, boxes[0].top, lo, hi),
    vAt: (y) => yToVolt(y, boxes[0].bottom, boxes[0].top, lo, hi),
    valueAt: (p, t) => {
      const v = !banded && !reserve && outputs[p] ? seriesValueAt(outputs[p], t) : null;
      return v === null ? null : { value: v * k, unit: unit.label };
    },
    readouts: laneH >= READ_LANE ? stage.probes.map((_, p) => ({ x: LABEL_X, y: (boxes[laneOf(p)].top + boxes[laneOf(p)].bottom) / 2 + READ_DY })) : undefined,
  };
}
