// 実験室のタイミングチャート(T387)の、段の並び・縦の範囲・軸の数字と、論理値 0・1 の区間(T388)。純粋。描くのは graphLabTiming.ts。
// 決まりは docs/spec/3.76-lab-scope-timing.md の「3. タイミングチャート」「4. 論理値(0・1)」。
import { logicBit } from '../judge/judge';
import type { ProbeKind } from './graphAxes';
import type { GraphReading } from './graphGeometry';
import { textWidth } from './graphLegend';
import { legendTop } from './graphLessonLegend';
import type { GraphProbes, ProbeDesc } from './graphProbes';
import type { TimeWindow } from './graphRange';
import type { ScopeChannel } from './scopeModel';

/** 寸法 [px]。label = 左の札、axis = 下の時間軸、min = 段の下限、pad = 段の上下と線の間、read = 段の名前の下に値を出す段の高さ、cell = 0・1 の数字を出す区間の幅の下限。 */
export const LAB_LANE = { label: 72, right: 10, axis: 18, min: 24, pad: 4, read: 34, cell: 16 } as const;

/** 縦の範囲の幅の下限(内部値。20 mV と 20 µA)。計算の誤差を大きく見せないため。 */
const MIN_SPAN: Readonly<Record<ProbeKind, number>> = { voltage: 0.02, current: 20e-6 };

/** 段 1 つ。out・live は出力(測定)・いまの回路の測定点の番号、ch はオシロ。 */
export interface LabLane {
  name: string;
  kind: ProbeKind;
  /** 測定点の色の番号(CH の段は使わない)。 */
  probe: number;
  out: number | null;
  live: number | null;
  ch: ScopeChannel | null;
}

/**
 * 上から OUT → 電流計 → CH の段。隠した段は除く。
 * measured があれば測定の並びに、測定のあとに足した測定点(live だけにあるもの)を続ける。同じ名前の測定点は同じ段。
 */
export function labLanes(
  probes: Pick<GraphProbes, 'out' | 'live'>,
  has: { measured: boolean; live: boolean },
  channels: readonly { ch: ScopeChannel; hidden: boolean }[],
): LabLane[] {
  const { out, live } = probes;
  const outs = has.measured ? out.desc : [];
  const lives = has.live || !has.measured ? live.desc : [];
  const same = (list: readonly ProbeDesc[], label: string): number | null => {
    const i = list.findIndex((d) => d.label === label);
    return i < 0 ? null : i;
  };
  const lanes: LabLane[] = [
    ...outs.flatMap((d, p) => (out.hidden(p) ? [] : [{ name: d.label, kind: d.kind, probe: p, out: p, live: same(lives, d.label), ch: null }])),
    ...lives.flatMap((d, p) => (live.hidden(p) || same(outs, d.label) !== null ? [] : [{ name: d.label, kind: d.kind, probe: p, out: null, live: p, ch: null }])),
  ];
  return [
    ...lanes.filter((l) => l.kind === 'voltage'),
    ...lanes.filter((l) => l.kind === 'current'),
    ...channels.filter((c) => !c.hidden).map((c): LabLane => ({ name: `CH${c.ch + 1}`, kind: 'voltage', probe: 0, out: null, live: null, ch: c.ch })),
  ];
}

/** 段の縦の範囲(内部値)。0 を必ず含み、幅が下限より狭ければ広げる。logic(0・1 を出している)なら電圧の段は 0〜5 V も含める。 */
export function laneRange(values: readonly ArrayLike<number>[], kind: ProbeKind, logic = false): { lo: number; hi: number } {
  const span = MIN_SPAN[kind];
  let lo = 0;
  let hi = logic && kind === 'voltage' ? 5 : 0;
  for (const list of values) {
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (hi - lo >= span) return { lo, hi };
  if (lo === 0) return { lo, hi: span };
  if (hi === 0) return { lo: -span, hi };
  const c = (lo + hi) / 2;
  return { lo: c - span / 2, hi: c + span / 2 };
}

/** 縦軸の数字。最大には単位を付ける(絶対値が 1 V 未満の段は mV、電流は mA)。最大に比べてごく小さい値は 0 とみなす。 */
export function laneAxisText(range: { lo: number; hi: number }, kind: ProbeKind): { hi: string; lo: string } {
  const max = Math.max(Math.abs(range.lo), Math.abs(range.hi));
  const milli = kind === 'current' || max < 1;
  const text = (v: number): string => {
    if (Math.abs(v) < max * 0.005) return '0';
    const x = Math.abs(v) * (milli ? 1e3 : 1);
    return `${v < 0 ? '−' : ''}${Number(x.toPrecision(x >= 100 ? 3 : 2))}`;
  };
  return { hi: `${text(range.hi)} ${kind === 'current' ? 'mA' : milli ? 'mV' : 'V'}`, lo: text(range.lo) };
}

/** 段の名前の下に出す値。計算の誤差(縦の範囲の下限の 1/1000 未満)は 0 と読む。 */
export function laneReading(v: number, kind: ProbeKind): GraphReading {
  const x = Math.abs(v) < MIN_SPAN[kind] / 1000 ? 0 : v;
  return kind === 'current' ? { value: x * 1e3, unit: 'mA' } : { value: x, unit: 'V' };
}

export interface AxisLabel {
  x: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}

const labelSpan = (l: AxisLabel): [number, number] => {
  const w = textWidth(l.text);
  const left = l.anchor === 'start' ? l.x : l.anchor === 'end' ? l.x - w : l.x - w / 2;
  return [left, left + w];
};

/** 時間軸の数字のうち、単位の付いた最後の数字と重なる手前の数字を省く。 */
export function fitAxisLabels(labels: readonly AxisLabel[]): AxisLabel[] {
  const last = labels[labels.length - 1];
  if (!last) return [];
  const [left] = labelSpan(last);
  return [...labels.slice(0, -1).filter((l) => labelSpan(l)[1] + 3 <= left), last];
}

/** どの段も下限を割らないグラフ本体の高さ [px]。凡例は 2 行ぶん取っておく(「出力」の前後で行の数が変わっても高さを変えない)。 */
export const labTimingMinHeight = (lanes: number, legendRows: number): number => legendTop(Math.max(2, legendRows)) + LAB_LANE.axis + LAB_LANE.min * Math.max(1, lanes);

export type BitText = '0' | '1' | '?';
/** 0・1 の状態が続く区間。 */
export interface BitRun {
  t0: number;
  t1: number;
  text: BitText;
}
/** 数字 1 つ(時刻と文字)。 */
export interface BitCell {
  t: number;
  text: BitText;
}

const textOf = (v: number): BitText => {
  const b = logicBit(v);
  return b === null ? '?' : b === 1 ? '1' : '0';
};

/** 窓の中の電圧の列を、状態が続く区間に分ける(区切りは状態が変わった最初の点)。端の区間は窓の端まで伸ばす。 */
export function bitRuns(times: ArrayLike<number>, values: ArrayLike<number>, win: TimeWindow): BitRun[] {
  const out: BitRun[] = [];
  const n = Math.min(times.length, values.length);
  for (let i = 0; i < n; i++) {
    const t = times[i];
    if (t < win.t0 || t > win.t1) continue;
    const text = textOf(values[i]);
    const last = out[out.length - 1];
    if (last) last.t1 = t;
    if (last?.text !== text) out.push({ t0: last ? t : win.t0, t1: t, text });
  }
  if (out.length > 0) out[out.length - 1].t1 = win.t1;
  return out;
}

/**
 * 数字の置き場所。spans は、どの段の状態も変わらない区間のうち幅が minS 以上のもの(全部の段の数字を中央にそろえて出す)。
 * cells は段ごと(runs と同じ並び)。そろう区間が 1 つも入らない長い区間には、その区間の中央に出す。
 */
export function bitCells(runs: readonly (readonly BitRun[])[], win: TimeWindow, minS: number): { spans: TimeWindow[]; cells: BitCell[][] } {
  const edges = [win.t0, ...runs.flatMap((r) => r.slice(1).map((x) => x.t0)), win.t1].sort((a, b) => a - b);
  const spans: TimeWindow[] = [];
  for (let i = 1; i < edges.length; i++) if (edges[i] - edges[i - 1] >= minS) spans.push({ t0: edges[i - 1], t1: edges[i] });
  const cells = runs.map((lane) => {
    const got: BitCell[] = [];
    let k = 0;
    for (const run of lane) {
      const before = got.length;
      for (; k < spans.length && spans[k].t1 <= run.t1; k++) {
        if (spans[k].t0 >= run.t0) got.push({ t: (spans[k].t0 + spans[k].t1) / 2, text: run.text });
      }
      if (got.length === before && run.t1 - run.t0 >= minS) got.push({ t: (run.t0 + run.t1) / 2, text: run.text });
    }
    return got;
  });
  return { spans, cells };
}
