// グラフに重ねるオシロの線(T257)。graph.ts は呼ぶだけ。判定・🔊・CSV・再生の輝点には使わない。
import type { GridPoint } from '../board/model';
import type { Evaluation } from '../stages/evaluate';
import { s } from './board/svg';
import type { ScopePath } from './graphGeometry';
import { legendLine } from './graphLegend';
import type { LegendItem } from './graphLegend';
import { tracePaths } from './graphPaths';
import type { Series, TimeWindow } from './graphRange';
import { scopeSeries } from './scopeModel';
import type { ScopeChannel } from './scopeModel';

/** グラフに渡すオシロの 1 チャンネル(最後に「出力」した評価と、ピンの点)。 */
export interface ScopeLine {
  ch: ScopeChannel;
  evaluation: Evaluation;
  point: GridPoint;
  /** 凡例で隠している(隠していても項目は残す)。 */
  hidden: boolean;
  toggle: () => void;
  /** 盤を変えて出力が「直前の出力」になっている間は薄く描く。 */
  faded: boolean;
}

/** 点列が取れたチャンネル。 */
export interface ScopeTrace {
  ch: ScopeChannel;
  series: Series;
  hidden: boolean;
  toggle: () => void;
  faded: boolean;
}

/** 線を描けるチャンネルだけ(評価にピンの点の節点がないチャンネルは除く)。点は出力と同じ窓・点の数(envCols があれば列ごとの最小・最大)で取る。 */
export function scopeTraces(lines: readonly ScopeLine[] | undefined, win: TimeWindow, n: number, envCols: number | null = null): ScopeTrace[] {
  const out: ScopeTrace[] = [];
  for (const l of lines ?? []) {
    const series = scopeSeries(l.evaluation, l.point, win, n, envCols);
    if (series) out.push({ ch: l.ch, series, hidden: l.hidden, toggle: l.toggle, faded: l.faded });
  }
  return out;
}

/** 出している線(縦軸の範囲に入れ、描く)。 */
export const shownScopeTraces = (traces: readonly ScopeTrace[]): ScopeTrace[] => traces.filter((t) => !t.hidden);

/** 左の軸の範囲に入れる点列(隠した線は入れない)。 */
export const scopeRangeSeries = (traces: readonly ScopeTrace[]): Series[] => shownScopeTraces(traces).map((t) => t.series);

export const scopeLabel = (ch: ScopeChannel): string => `オシロ${ch + 1}`;

/** 凡例の「オシロ1」「オシロ2」(線があるチャンネルだけ。押して出し隠し)。 */
export function scopeLegendItems(traces: readonly ScopeTrace[]): LegendItem[] {
  return traces.map((t) => ({
    sample: legendLine(`g-scope ch-${t.ch + 1}`),
    text: scopeLabel(t.ch),
    width: 46,
    short: scopeLabel(t.ch),
    shortWidth: 36,
    own: { key: `scope${t.ch + 1}`, hidden: t.hidden, toggle: t.toggle },
  }));
}

/** 出している線の画面座標(「出力」の演出が、出力と一緒に左から描く)。 */
export function scopePaths(traces: readonly ScopeTrace[], xs: (series: Series, i: number) => number, y: (v: number) => number): ScopePath[] {
  const shown = shownScopeTraces(traces);
  const xy = tracePaths({ outputs: shown.map((t) => t.series), hidden: () => false, xs, yc: () => y, envelope: true });
  return shown.map((t, i) => ({ ch: t.ch === 0 ? 1 : 2, cls: `g-scope ch-${t.ch + 1}`, xy: xy[i] }));
}

/** 出している線を描く(出力の線の上)。pts は点列 → 座標の文字列。 */
export function appendScopeLines(svg: SVGElement, traces: readonly ScopeTrace[], pts: (series: Series) => string[]): void {
  for (const t of shownScopeTraces(traces)) {
    svg.append(s('polyline', { class: `g-scope ch-${t.ch + 1}${t.faded ? ' faded' : ''}`, points: pts(t.series).join(' ') }));
  }
}
