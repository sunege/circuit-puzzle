// グラフに重ねるオシロの線(T257)。graph.ts は呼ぶだけ。判定・🔊・CSV・再生の輝点には使わない。
import type { GridPoint } from '../board/model';
import type { Evaluation } from '../stages/evaluate';
import { s } from './board/svg';
import type { ScopePath } from './graphGeometry';
import { rangeValues } from './graphLab';
import { LEGEND_Y, legendLine, textWidth } from './graphLegend';
import { formatDiv } from './labView';
import type { LabGraphView } from './labView';
import { chFraction, fitScale } from './scopeScale';
import type { ChScale } from './scopeScale';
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

/** 呼び名: パズルは「オシロ1」、実験室は「CH1」(T385)。 */
export const scopeLabel = (ch: ScopeChannel, lab = false): string => `${lab ? 'CH' : 'オシロ'}${ch + 1}`;

/** CH ごとの縦軸(実験室。T386)。 */
export interface ChannelScales {
  /** 線がちょうど収まる目盛りと位置(実験室で線のあるチャンネルだけ。「表示」の行の初めの値)。 */
  fit(ch: ScopeChannel): ChScale | null;
  /** 「CH ごと」の間の目盛りと位置(手で決めた値がなければ fit)。null なら左の軸で描く。 */
  of(ch: ScopeChannel): ChScale | null;
  /** 自分の軸の線を 1 本でも出している(左の軸も 8 目盛りの格子にする)。 */
  gridded: boolean;
}

export function channelScales(traces: readonly ScopeTrace[], view: LabGraphView | undefined, lab: boolean): ChannelScales {
  const fitOf = (t: ScopeTrace): ChScale => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const values of rangeValues(t.series)) {
      for (let i = 0; i < values.length; i++) {
        const v = values[i];
        if (!Number.isFinite(v)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    return lo <= hi ? fitScale(lo, hi) : fitScale(0, 0);
  };
  const fits = new Map(lab ? traces.map((t) => [t.ch, fitOf(t)]) : []);
  const fit = (ch: ScopeChannel): ChScale | null => fits.get(ch) ?? null;
  const of = (ch: ScopeChannel): ChScale | null => {
    const auto = fit(ch);
    return auto && view?.chAxis === 'own' ? (view.ch[ch] ?? auto) : null;
  };
  return { fit, of, gridded: traces.some((t) => !t.hidden && of(t.ch) !== null) };
}

/** 自分の軸の電圧 → 画面の y(枠の少し外で止める。外は枠で切る)。 */
export const channelY = (scale: ChScale, y0: number, y1: number): ((v: number) => number) => (v) =>
  Math.min(y0 + 4, Math.max(y1 - 4, y0 - (y0 - y1) * chFraction(scale, v)));

/** 凡例の「オシロ1」「オシロ2」(線があるチャンネルだけ。押して出し隠し)。band は見本を塗りの四角にする(音響モードの実験室)。divOf が返すチャンネルは目盛りの大きさを足す(「CH1 10 mV」。T386)。 */
export function scopeLegendItems(traces: readonly ScopeTrace[], lab = false, band = false, divOf: (ch: ScopeChannel) => number | null = () => null): LegendItem[] {
  return traces.map((t) => {
    const div = divOf(t.ch);
    const name = scopeLabel(t.ch, lab);
    const text = div === null ? name : `${name} ${formatDiv(div, 'V').replace('/div', '')}`;
    return {
      sample: band ? (x: number): SVGElement => s('rect', { class: `g-scope-band ch-${t.ch + 1}`, x, y: LEGEND_Y - 5, width: 18, height: 10 }) : legendLine(`g-scope ch-${t.ch + 1}`),
      text,
      width: div !== null ? textWidth(text) + 4 : lab ? 28 : 46,
      short: text,
      shortWidth: div !== null ? textWidth(text) + 4 : lab ? 26 : 36,
      own: { key: `scope${t.ch + 1}`, hidden: t.hidden, toggle: t.toggle },
    };
  });
}

/** 自分の軸の 0 V の高さの印(枠の左端の番号つきの札。CH2 は 16 px 右)。枠の外なら端に寄せて矢印。隠した線は出さない。 */
export function appendZeroMarks(svg: SVGElement, traces: readonly ScopeTrace[], scales: ChannelScales, box: { x0: number; y0: number; y1: number }): void {
  const { x0, y0, y1 } = box;
  for (const t of shownScopeTraces(traces)) {
    const scale = scales.of(t.ch);
    if (!scale) continue;
    const y = y0 - (y0 - y1) * chFraction(scale, 0);
    const at = Math.min(y0 - 6, Math.max(y1 + 6, y));
    const x = x0 + t.ch * 16;
    const out = y < y1 - 0.5 ? '↑' : y > y0 + 0.5 ? '↓' : '';
    svg.append(
      s('g', { class: `g-ch-zero ch-${t.ch + 1}` },
        s('path', { d: `M${x} ${at - 6}h9l5 6l-5 6h-9z` }),
        s('text', { x: x + 5, y: at, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, out || String(t.ch + 1))),
    );
  }
}

/** 出している線の画面座標(「出力」の演出が、出力と一緒に左から描く)。 */
export function scopePaths(traces: readonly ScopeTrace[], xs: (series: Series, i: number) => number, y: (v: number) => number): ScopePath[] {
  const shown = shownScopeTraces(traces);
  const xy = tracePaths({ outputs: shown.map((t) => t.series), hidden: () => false, xs, yc: () => y, envelope: true });
  return shown.map((t, i) => ({ ch: t.ch === 0 ? 1 : 2, cls: `g-scope ch-${t.ch + 1}`, xy: xy[i] }));
}

/** 出している線を描く(出力の線の上)。pts は点列 → 座標の文字列。band があれば線の代わりに塗りつぶしの帯にする(音響モードの実験室。T385)。 */
export function appendScopeLines(svg: SVGElement, traces: readonly ScopeTrace[], pts: (series: Series) => string[], band?: (series: Series, cls: string) => SVGElement | null): void {
  for (const t of shownScopeTraces(traces)) {
    const tail = `ch-${t.ch + 1}${t.faded ? ' faded' : ''}`;
    svg.append(band?.(t.series, `g-scope-band ${tail}`) ?? s('polyline', { class: `g-scope ${tail}`, points: pts(t.series).join(' ') }));
  }
}
