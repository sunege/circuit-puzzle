// 論理の面のタイミングチャート(T305)。信号ごとに段を縦に並べ、各行の読む時刻に 0・1 の数字を出す。
// 段の模型は timingModel.ts。描き方の寸法・見せ方は docs/spec/3.63-timing-chart.md。
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { seriesValueAt } from './graphGeometry';
import type { ScopePath } from './graphGeometry';
import { niceTicks } from './graphAxis';
import { appendLegend, legendLine, placeLegend } from './graphLegend';
import type { LegendItem } from './graphLegend';
import type { Series } from './graphRange';
import { splitOverline, TIMING_HIGH_V, TIMING_LAYOUT, pinLanes, timingBands, timingLanes } from './timingModel';
import type { TimingLane } from './timingModel';

const { legend: LEGEND_H, axis: AXIS_H, label: LABEL_W, minLane: MIN_LANE, maxLane: MAX_LANE, pad: PAD } = TIMING_LAYOUT;
const RIGHT = 10;
const CHIP = 16;
const V_LO = -0.3;
const V_HI = 5.5;
/** 太字 11 px の 1 文字の幅の目安(上線の長さ)。 */
const CHAR_W = 7;
/** 目標の段の札で、名前の左に添える文字と、名前との間 [px]。 */
const WANT_NOTE = '目標';
const NOTE_GAP = 4;

/** 凡例: 目標(白い点線)と、測ったあとはあなたの出力。 */
function legendItems(measured: boolean): LegendItem[] {
  const items: LegendItem[] = [{ sample: legendLine('g-tm-expect'), text: '目標', width: 34, short: '目標', shortWidth: 30 }];
  if (measured) items.push({ sample: legendLine('g-out'), text: 'あなたの出力', width: 80, short: '出力', shortWidth: 30 });
  return items;
}

/**
 * 演出の間は結果を先に見せない: 出力とオシロのピンの段は数字を出さず、線は演出が左から描く。目標の段はそのまま。
 */
const isSwept = (lane: TimingLane): boolean => lane.kind === 'pin' || lane.kind === 'out';
const duringSweep = (lane: TimingLane): TimingLane => (isSwept(lane) ? { ...lane, cells: [] } : lane);

const lineClass = (lane: TimingLane): string => `g-tm-line c-${lane.color}`;

/** タイミングチャートを svg に描く。geometry.paths は出力の段の線(演出の輝点・再生の丸が上を動く)。 */
export function renderTimingGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, measured, trace } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const d = stage.durationS;
  const ghost = trace === 'ghost';
  const reserve = trace === 'reserve';
  const bands = timingBands(stage);
  const lanes = timingLanes(stage, measured, pinLanes(stage, input.scopeLines)).map((l) => (reserve ? duringSweep(l) : l));
  const x0 = LABEL_W + 2;
  const x1 = W - RIGHT;
  const top = LEGEND_H;
  const lh = Math.max(MIN_LANE, Math.min(MAX_LANE, (H - LEGEND_H - AXIS_H) / Math.max(1, lanes.length)));
  const bottom = top + lh * lanes.length;
  const XT = (t: number): number => x0 + ((x1 - x0) * t) / d;
  /** 段 i の、電圧 v(0〜5 V が 0 と 1 の線の間)の y。 */
  const yIn = (i: number, v: number): number => {
    const c = Math.min(V_HI, Math.max(V_LO, v));
    return top + lh * (i + 1) - PAD - (c / TIMING_HIGH_V) * (lh - 2 * PAD);
  };
  const vOf = (i: number, y: number): number => ((top + lh * (i + 1) - PAD - y) / (lh - 2 * PAD)) * TIMING_HIGH_V;
  const XS = (series: Series, i: number): number => XT(series.t0 + ((series.t1 - series.t0) * i) / Math.max(1, series.values.length - 1));
  const polyline = (series: Series, i: number): string =>
    Array.from({ length: series.values.length }, (_, k) => `${XS(series, k).toFixed(1)},${yIn(i, series.values[k]).toFixed(1)}`).join(' ');
  const wantPoints = (want: readonly (0 | 1)[], i: number): string =>
    bands.map((b, k) => `${XT(b.t0).toFixed(1)},${yIn(i, want[k] * TIMING_HIGH_V).toFixed(1)} ${XT(b.t1).toFixed(1)},${yIn(i, want[k] * TIMING_HIGH_V).toFixed(1)}`).join(' ');

  // 区間の帯(1 つおき)・段の区切り・行の区切りの縦の点線
  bands.forEach((b, k) => {
    if (k % 2 === 1) svg.append(s('rect', { class: 'g-tm-band', x: XT(b.t0), y: top, width: XT(b.t1) - XT(b.t0), height: bottom - top }));
  });
  for (let i = 1; i < lanes.length; i++) svg.append(s('line', { class: 'g-tm-lane', x1: x0, x2: x1, y1: top + lh * i, y2: top + lh * i }));
  bands.slice(1).forEach((b) => svg.append(s('line', { class: 'g-tm-sep', x1: XT(b.t0), x2: XT(b.t0), y1: top, y2: bottom })));

  // 線(目標の段は点線、ほかは測った電圧)と数字
  // 目標は盤によらず正しいので、出力の前・盤を変えたあと(ghost)でも薄くしない
  // ピンの段は薄さを段ごとに持つ(出力の前の ghost に巻き込まない。盤を変えるまで濃いまま)
  const data = s('g', { class: ghost ? 'g-tm-data ghost' : 'g-tm-data' });
  const layerOf = (l: TimingLane): SVGElement => {
    if (l.kind === 'pin') return s('g', { class: l.faded ? 'g-tm-pin faded' : 'g-tm-pin' });
    return l.kind === 'want' ? s('g', { class: 'g-tm-want' }) : data;
  };
  const layers = lanes.map(layerOf);
  lanes.forEach((lane, i) => {
    if (lane.want) layers[i].append(s('polyline', { class: 'g-tm-expect', points: wantPoints(lane.want, i) }));
    if (!lane.series || (reserve && isSwept(lane))) return;
    const cls = lane.kind === 'out' ? `g-out g-tm-out ${lane.color}` : lineClass(lane);
    layers[i].append(s('polyline', { class: cls, points: polyline(lane.series, i) }));
  });
  lanes.forEach((lane, i) => {
    const cy = top + lh * i + lh / 2;
    lane.cells.forEach((cell, r) => {
      const cx = XT(bands[r]?.atS ?? 0);
      layers[i].append(
        s('g', { class: `g-tm-cell tone-${cell.tone} kind-${lane.kind}` }, s('rect', { class: 'g-tm-chip', x: cx - CHIP / 2, y: cy - CHIP / 2, width: CHIP, height: CHIP, rx: 4 }), s('text', { class: 'g-tm-num', x: cx, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, cell.text)),
      );
    });
  });
  svg.append(data, ...layers.filter((l) => l !== data));
  svg.append(s('rect', { class: 'g-frame', x: x0, y: top, width: x1 - x0, height: bottom - top }));

  // 左の札(右寄せ・太字。上線の合成文字は文字から除いて線を引く。目標の段は名前の左に小さく「目標」)
  lanes.forEach((lane, i) => {
    const cy = top + lh * i + lh / 2;
    const { base, overline } = splitOverline(lane.name);
    svg.append(s('text', { class: `g-tm-label c-${lane.color}`, x: LABEL_W - 4, y: cy, 'text-anchor': 'end', 'dominant-baseline': 'central' }, base));
    if (lane.kind === 'want') svg.append(s('text', { class: 'g-tm-note', x: LABEL_W - 4 - base.length * CHAR_W - NOTE_GAP, y: cy, 'text-anchor': 'end', 'dominant-baseline': 'central' }, WANT_NOTE));
    if (overline) svg.append(s('line', { class: `g-tm-over c-${lane.color}`, x1: LABEL_W - 4 - base.length * CHAR_W, x2: LABEL_W - 4, y1: cy - 8, y2: cy - 8 }));
  });

  // 時間軸: 読む時刻の三角と 0.5 s ごとの目盛り
  bands.forEach((b) => {
    const x = XT(b.atS);
    svg.append(s('polygon', { class: 'g-tm-at', points: `${x - 3.5},${bottom + 1} ${x + 3.5},${bottom + 1} ${x},${bottom + 6}` }));
  });
  niceTicks(0, d, 5).forEach((t, k, all) => {
    const x = XT(t);
    svg.append(s('line', { class: 'g-tick-line g-tm-tick', x1: x, x2: x, y1: bottom, y2: bottom + 3 }), s('text', { class: 'g-tick', x, y: bottom + 15, 'text-anchor': k === all.length - 1 && x > x1 - 12 ? 'end' : 'middle' }, `${t} s`));
  });

  if (input.issues.length > 0) svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (top + bottom) / 2, 'text-anchor': 'middle' }, input.issues[0]));

  // 凡例(右端はタイミング | 波形のボタンの幅を空ける)
  const items = legendItems(measured !== null);
  appendLegend(svg, items, x0, W, 0, input.legendReserve ?? 0);

  // 出力の段の線(画面座標)。演出の輝点・再生の丸が使う。盤を変えたあと(ghost)は動かさないので空
  const outs = lanes.map((l, i) => ({ l, i })).filter((e) => e.l.kind === 'out');
  const pathOf = (series: Series, i: number): Float64Array => {
    const xy = new Float64Array(series.values.length * 2);
    for (let k = 0; k < series.values.length; k++) {
      xy[k * 2] = XS(series, k);
      xy[k * 2 + 1] = yIn(i, series.values[k]);
    }
    return xy;
  };
  const paths = outs.map(({ l, i }) => (ghost || !l.series ? new Float64Array(0) : pathOf(l.series, i)));
  const scopePaths = reserve ? lanes.flatMap((l, i): ScopePath[] => (l.kind === 'pin' && l.series ? [{ ch: l.color === 'ch2' ? 2 : 1, cls: lineClass(l), xy: pathOf(l.series, i) }] : [])) : undefined;
  const first = outs[0]?.i ?? 0;
  const valueAt = (p: number, t: number): { value: number; unit: string } | null => {
    const series = ghost || reserve ? null : outs[p]?.l.series;
    const v = series ? seriesValueAt(series, t) : null;
    return v === null || v === undefined ? null : { value: v, unit: 'V' };
  };
  return {
    n: outs[0]?.l.series?.values.length ?? 0,
    paths,
    scopePaths,
    xAt: XT,
    box: { x0, x1, y0: bottom, y1: top },
    win: { t0: 0, t1: d },
    yRange: { lo: V_LO, hi: V_HI },
    yAt: (v) => yIn(first, v),
    vAt: (y) => vOf(first, y),
    valueAt,
  };
}
