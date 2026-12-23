// 論理の面のタイミングチャート(T305)の段の模型。DOM に触れない純粋なロジック。
// 描くのは graphTiming.ts、切り替えのボタンは screens/timingToggle.ts。
import { logicBit, nearestStepIndex } from '../judge/judge';
import type { Evaluation } from '../stages/evaluate';
import type { StageDef } from '../stages/types';
import type { ScopeLine } from './graphScope';
import { sampleWindow } from './graphRange';
import type { Series } from './graphRange';
import { readProbe } from '../sim/probe';
import { pointKey } from './tester';

/** 線の点の数(観測時間を等分)。演出の輝点と再生の丸がこの点列の上を動く。 */
export const TIMING_POINTS = 400;

/** 寸法 [px]。段の高さは 24 が標準で、領域が高ければ 44 まで、低くても 22 未満にはしない。 */
export const TIMING_LAYOUT = { legend: 18, axis: 18, label: 56, minLane: 22, maxLane: 44, pad: 5 } as const;

/** 入力の「1」を描く高さ [V]。測っていないとき(段差)に使う。 */
export const TIMING_HIGH_V = 5;

/** 同じ時刻とみなす差 [s]。 */
const EDGE_EPS_S = 1e-6;

/** 真理値表の 1 行に当たる時間の区間と、読む時刻。 */
export interface TimingBand {
  t0: number;
  t1: number;
  atS: number;
}

type LogicSpec = Extract<StageDef['judge'], { type: 'logic' }>;

const logicSpec = (stage: StageDef): LogicSpec | null => (stage.judge.type === 'logic' ? stage.judge : null);

/** 固定の方形波の信号源とスイッチが切り替わる時刻(0 と観測の終わりは除く。同じ時刻は 1 つ。小さい順)。 */
function inputEdges(stage: StageDef): number[] {
  const d = stage.durationS;
  const out: number[] = [];
  for (const part of stage.fixedParts) {
    if (part.type === 'acSource' && part.params?.wave === 'square') {
      // 方形波は hz·t + phase が半整数になるたびに切り替わる
      const { hz, phase = 0 } = part.params;
      for (let k = Math.ceil(2 * phase); (k / 2 - phase) / hz < d; k++) out.push((k / 2 - phase) / hz);
    }
    out.push(...(part.timing?.flips ?? []));
  }
  const inside = out.filter((t) => t > EDGE_EPS_S && t < d - EDGE_EPS_S).sort((a, b) => a - b);
  return inside.filter((t, i) => i === 0 || t - inside[i - 1] > EDGE_EPS_S);
}

/**
 * 行ごとの区間。論理の面でなければ空。入力の変わる時刻の数 + 1 が行の数と同じで、各行の atS が順に 1 つずつの区間に
 * 入るなら、その時刻で区切る。そうでなければ観測時間を行の数で等分する。
 */
export function timingBands(stage: StageDef): TimingBand[] {
  const spec = logicSpec(stage);
  if (!spec) return [];
  const n = spec.rows.length;
  const d = stage.durationS;
  const edges = [0, ...inputEdges(stage), d];
  const fits = edges.length === n + 1 && spec.rows.every((row, k) => edges[k] <= row.atS && row.atS <= edges[k + 1]);
  const at = (k: number): number => (fits ? edges[k] : (k * d) / n);
  return spec.rows.map((row, k) => ({ t0: at(k), t1: at(k + 1), atS: row.atS }));
}

/** 段の種類。in = 入力、pin = オシロのピン、want = 出力の目標(出力の段のすぐ上)、out = 出力。 */
export type LaneKind = 'in' | 'pin' | 'want' | 'out';

/** 段の色の目印(CSS の `c-…`)。 */
export type LaneColor = 'in' | 'ch1' | 'ch2' | `probe-${number}`;

/** 数字の見せ方。 */
export type CellTone = 'plain' | 'ok' | 'ng' | 'undecided';

export interface TimingCell {
  text: '0' | '1' | '?';
  tone: CellTone;
}

export interface TimingLane {
  /** 左の札の名前(上線の合成文字を含むことがある。splitOverline で分ける)。 */
  name: string;
  kind: LaneKind;
  color: LaneColor;
  /** 電圧の点列(TIMING_POINTS 点、0〜観測時間)。目標の段と、出力の前の出力の段は null。 */
  series: Series | null;
  /** 行ごとの数字。出力の前の出力の段は空。 */
  cells: TimingCell[];
  /** 目標の段の、真理値表の期待(行ごと)。目標以外は null。 */
  want: (0 | 1)[] | null;
  /** ピンの段だけ: 盤を変える前の評価の線(薄く描く)。 */
  faded?: boolean;
}

/** 名前の上線の合成文字(U+0304)を分ける。`S̄` → { base: 'S', overline: true }。 */
export function splitOverline(name: string): { base: string; overline: boolean } {
  const base = name.replace(/̄/g, '');
  return { base, overline: base !== name };
}

/** 段の数(入力 + ピン + 出力ごとの目標と出力)。高さの足りない領域を広げるのに使う。 */
export function timingLaneCount(stage: StageDef, pins = 0): number {
  const spec = logicSpec(stage);
  return spec ? spec.inputs.length + pins + stage.probes.length * 2 : 0;
}

/** 段が `TIMING_LAYOUT.minLane` を割らない領域の高さ [px]。 */
export const timingMinHeight = (lanes: number): number => TIMING_LAYOUT.legend + TIMING_LAYOUT.axis + TIMING_LAYOUT.minLane * lanes;

/** 数字を 0 / 1 / ? にする(決まらないとき ?)。 */
const bitCell = (v: number): TimingCell => {
  const bit = logicBit(v);
  return bit === null ? { text: '?', tone: 'undecided' } : { text: String(bit) as '0' | '1', tone: 'plain' };
};

/** 点 (x, y) の節点の電圧の列(評価の全ステップ)。なければ null。 */
function nodeVoltages(evaluation: Evaluation, p: { x: number; y: number }): { times: ArrayLike<number>; values: ArrayLike<number> } | null {
  const node = evaluation.pointNodes?.[pointKey(p)];
  const sim = evaluation.sim;
  if (!sim || node === undefined) return null;
  const values = sim.voltages[node];
  return values && values.length > 0 ? { times: sim.times, values } : null;
}

/** 行ごとの 0/1 を、各区間の間ずっと続く段差の点列にする(測る前の入力)。 */
function stepSeries(bands: readonly TimingBand[], bits: readonly (0 | 1)[], durationS: number): Series {
  const values = new Float64Array(TIMING_POINTS);
  for (let i = 0; i < TIMING_POINTS; i++) {
    const t = (durationS * i) / (TIMING_POINTS - 1);
    const found = bands.findIndex((b) => t < b.t1);
    values[i] = (bits[found < 0 ? bands.length - 1 : found] ?? 0) * TIMING_HIGH_V;
  }
  return { t0: 0, t1: durationS, values };
}

/** 点の電圧の段(入力・ピン)。時刻の点列と、各行の読む時刻の数字。 */
export function voltageLane(
  base: Pick<TimingLane, 'name' | 'kind' | 'color'>,
  evaluation: Evaluation,
  point: { x: number; y: number },
  stage: StageDef,
): TimingLane {
  const spec = logicSpec(stage);
  const v = nodeVoltages(evaluation, point);
  const rows = spec?.rows ?? [];
  if (!v) return { ...base, series: null, cells: rows.map(() => ({ text: '?', tone: 'undecided' })), want: null };
  const series: Series = { t0: 0, t1: stage.durationS, values: sampleWindow(v.times, v.values, 0, stage.durationS, TIMING_POINTS) };
  const cells = rows.map((row) => bitCell(v.values[nearestStepIndex(v.times, row.atS)] ?? 0));
  return { ...base, series, cells, want: null };
}

/** オシロのピンの段(CH1 → CH2。T306)。隠したチャンネルと、点の電圧が取れないチャンネルは段にしない。 */
export function pinLanes(stage: StageDef, lines: readonly ScopeLine[] | undefined): TimingLane[] {
  return [...(lines ?? [])]
    .filter((l) => !l.hidden)
    .sort((a, b) => a.ch - b.ch)
    .map((l): TimingLane => {
      const base = { name: `CH${l.ch + 1}`, kind: 'pin' as const, color: l.ch === 0 ? ('ch1' as const) : ('ch2' as const) };
      return { ...voltageLane(base, l.evaluation, l.point, stage), faded: l.faded };
    })
    .filter((lane) => lane.series !== null);
}

/**
 * タイミングチャートの段(上から 入力 → extra(オシロのピン。pinLanes)→ 出力ごとに 目標・出力)。
 * evaluation が null(出力の前)なら、入力は真理値表の in の段差と数字、出力の段は空。目標の段は測定によらず同じ。
 * 入力は judge.inputs の名前と同じ札の印(stage.markers)の点の電圧。出力は stage.probes の電圧と judge.logic のマス。
 */
export function timingLanes(stage: StageDef, evaluation: Evaluation | null, extra: readonly TimingLane[] = []): TimingLane[] {
  const spec = logicSpec(stage);
  if (!spec) return [];
  const bands = timingBands(stage);
  const ev = evaluation?.sim ? evaluation : null;
  const inputs = spec.inputs.map((name, i): TimingLane => {
    const base = { name, kind: 'in' as const, color: 'in' as const };
    const marker = stage.markers.find((m) => m.label === name);
    if (ev && marker) return voltageLane(base, ev, marker, stage);
    const bits = spec.rows.map((r) => r.in[i]);
    return { ...base, series: stepSeries(bands, bits, stage.durationS), cells: bits.map((b) => ({ text: String(b) as '0' | '1', tone: 'plain' })), want: null };
  });
  const logic = ev?.judge?.logic ?? null;
  const outputs = stage.probes.flatMap((probe, k): TimingLane[] => {
    const base = { name: probe.label || `OUT${k + 1}`, color: `probe-${k}` as const };
    const want = spec.rows.map((r) => r.out[k]);
    const probeRef = ev?.probes[k];
    const series: Series | null = ev?.sim && probeRef ? { t0: 0, t1: stage.durationS, values: sampleWindow(ev.sim.times, readProbe(ev.sim, probeRef), 0, stage.durationS, TIMING_POINTS) } : null;
    const cells = spec.rows.flatMap((_, r): TimingCell[] => {
      const c = logic?.[r]?.[k];
      if (!c) return [];
      return [c.bit === null ? { text: '?', tone: 'undecided' } : { text: String(c.bit) as '0' | '1', tone: c.ok ? 'ok' : 'ng' }];
    });
    return [
      { ...base, kind: 'want', series: null, cells: want.map((b) => ({ text: String(b) as '0' | '1', tone: 'plain' })), want },
      { ...base, kind: 'out', series, cells, want: null },
    ];
  });
  return [...inputs, ...extra, ...outputs];
}
