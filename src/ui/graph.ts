import type { Evaluation } from '../stages/evaluate';
import { ENVELOPE_BINS, errorDenominator, windowStartIndex } from '../judge/judge';
import type { TargetView } from './screens/targetToggle';
import { bandPolygon, envelopeBand, envelopeBandPolygon, outputBandPolygon } from './graphEnvelope';
import type { Target } from '../judge/judge';
import type { BoardState } from '../board/model';
import { appendBurnMark, burnMark, switchMarks } from './graphMarks';
import { bandHalfWidth } from './graphAxis';
import { leftRange } from './graphLeftRange';
import { canViewPuzzle } from './puzzleView';
import { tracePaths } from './graphPaths';
import { appendDataLayer } from './graphClip';
import { appendClipMarks } from './graphClipMarks';
import type { ClipMark } from './graphClipMarks';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';
import { formatQuantity } from './format';
import { appendLegend, placeLegend, standardLegendItems } from './graphLegend';
import { appendLessonLegend, legendTop, lessonLegendLayout, styleSamples, TOP_BASE } from './graphLessonLegend';
import { timeWindow as labTimeWindow, voltToY, yToVolt } from './labView';
import { appendGrid, appendRightAxis } from './graphGrid';
import { alignZeroAxes, autoRange } from './graphAxes';
import { graphProbes } from './graphProbes';
import type { ProbeSet } from './graphProbes';
import type { AutoRange, AxisSide } from './graphAxes';
import type { LabGraphView } from './labView';
import type { BodeInput } from './graphBode';
import { inputOutlines, type InputLine } from './graphInput';
import { appendScopeLines, appendZeroMarks, channelScales, channelY, scopePaths, scopeLegendItems, scopeRangeSeries, scopeTraces, type ScopeLine } from './graphScope';
import type { ScopeChannel } from './scopeModel';
export { formatRippleSummary, rippleParts, rippleSummary } from './graphSummary';
export type { RippleSummary } from './graphSummary';
export { switchMarks } from './graphMarks';
export type { SwitchMark } from './graphMarks';
import { clipSeries, labBaseRange, timeWindow } from './graphRange';
import { envelopePoints, rangeValues, traceSeries } from './graphLab';
import type { RefinedTrace } from './graphLab';
import type { GraphZoom, Series } from './graphRange';
import { measuresOnly } from '../stages/blackBox';
import { splitOutputs } from './graphPrevious';
import { seriesValueAt } from './graphGeometry';
import type { GraphGeometry } from './graphGeometry';

/** 判定区間を拡大したときの出力の点数(判定区間 0.5 s を約 1.25 ms 刻み)。 */
const JUDGE_POINTS = 400;

/** 出力の線の見せ方。solid = 実線、ghost = 前回の測定として薄く、reserve = 描かず軸だけ合わせる(演出中)。 */
export type TraceMode = 'solid' | 'ghost' | 'reserve';

export interface GraphInput {
  stage: StageDef;
  target: Target;
  /** 今の盤面の検証エラー。あれば 1 行出す。 */
  issues: string[];
  /** 出力の線の元になる、測定した評価。null なら出力は描かない。 */
  measured: Evaluation | null;
  trace: TraceMode;
  /** 見せ方(T35)。'judge' は ripple の面だけ判定区間を拡大する(他の面では全体と同じ)。省略は 'full'。 */
  zoom?: GraphZoom;
  /** 凡例の行の右端から空けておく幅(px。拡大のトグルを置く)。入らなければ凡例を短い表記にする。 */
  legendReserve?: number;
  /** 試し表示(T67): いまの盤面(仮の盤面を含む)の評価。あれば点線で薄く重ねる。issues・ショート・シミュレーションなしのときは描かない。 */
  live?: Evaluation | null;
  /** 凡例の行の左端(画面の x)。試しトグルが左上にあるとき、その右から始める。省略は軸の左端。 */
  legendLeft?: number;
  /** 時刻を決められる面(T70)で、縦の点線の元になる盤面(timing を持つスイッチ類)。省くと点線は出ない。 */
  board?: BoardState;
  /** 枠の左下に小さく出す注意(T124。実験室の「細かく計算しきれません」)。 */
  note?: string;
  /** 実験室の表示の状態(T125)。hidden の測定点は線・範囲・丸を出さない。 */
  labView?: LabGraphView;
  /** 実験室の凡例を押したとき(測定点 p の表示・非表示。current は実験室の電流計の名前。T184)。あれば凡例の項目がボタンになる。 */
  onToggleProbe?: (p: number, current?: string) => void;
  /** 試しの線(live)を隠している。onToggleLive があれば凡例の「いまの回路」が押せるボタンになる(隠していても項目は残す)。 */
  hideLive?: boolean;
  onToggleLive?: () => void;
  /** 「直前の出力」(パズルの面で trace が ghost のときの measured。T226)を隠している。onTogglePrevious があれば凡例の項目が押せるボタンになる。 */
  hidePrevious?: boolean;
  onTogglePrevious?: () => void;
  /** 音の面の入力の線(inputSource のある面)。凡例の「入力」で出し隠しする(隠していても項目は残す)。 */
  inputLine?: InputLine;
  /** 凡例の「目標」「許容幅」の出し隠し(パズルの面の標準の凡例だけ) */
  targetView?: TargetView;
  /** オシロの線(T257。最後に「出力」した評価のピンの点の電圧)。線が取れたチャンネルだけ描き、凡例に出す。 */
  scopeLines?: readonly ScopeLine[];
  /** 実験室の細かく計算し直した窓(T129)。出力の線だけをこれで描く。 */
  refined?: RefinedTrace | null;
  /** 今の時刻 [s](T278)。スペクトルの区間が時刻のまわりのとき、その中心。再生の時刻か、なければ観測時間の右端。 */
  timeS?: number;
  /** 実験室の周波数特性(T131)。renderBodeGraph が使う。 */
  bode?: BodeInput;
}

export type { GraphGeometry, GraphReading } from './graphGeometry';

export { axisUnit, isMixedUnits, kindsOf, probeAxes, unitOf } from './graphAxes';
export type { AxisSide, Unit } from './graphAxes';

export { bandHalfWidth, clipLabel, niceTicks } from './graphAxis';

const MARGIN = { left: 42, right: 14, top: TOP_BASE, bottom: 24 };
/** 電圧と電流を混ぜた面の右の余白(右の mA の軸の数値と単位。T155)。 */
const MARGIN_RIGHT_MIXED = 32;
/** 枠の左端の x(縦軸の目盛りの数値と単位はこれより左)。試しの札をここから置く。 */
export const PLOT_LEFT = MARGIN.left;

/** 目標・許容幅・出力を重ねたグラフを svg に描く。中身は毎回作り直す。 */
export function renderGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, target, measured } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const lab = measuresOnly(stage); // 実験室(T72)・ブラックボックス(T106): 目標・帯・判定区間は描かない
  const view = input.labView;
  const probeCount = target.samples.length;
  // 単元の面で測定点が 2 つ以上なら、凡例で測定点ごとに出し隠しする(T177)。判定には効かない
  const lessonLegend = stage.lesson === true && probeCount > 1;
  // 測定点ごとの種類・軸・出し隠し(T155・T184)。電圧と電流を混ぜたら電流を右の mA の軸で描く。実験室は測った並び(電圧 → 電流計)から
  const pr = graphProbes({ stage, measured, live: input.live, view, toggles: stage.lab === true || lessonLegend });
  const { hidden: hide, side: sideOf } = pr.out;
  const mixed = pr.mixed;
  const unit = pr.unit('left');
  const rightUnit = pr.unit('right');
  const marks = switchMarks(stage, input.board);
  const k = unit.scale;
  const labelOf = (p: number): string => pr.out.desc[p]?.label ?? `OUT${p + 1}`;
  const issues = input.issues;
  const tolerance = !lab && stage.judge.type === 'waveform' ? stage.judge.tolerance : null;
  const N = target.samples[0]?.length ?? 200;
  // 判定しない区間の終わり(waveform の fromS・ripple・oscillation)。帯は fromS 以降の点だけに描く
  const skipUntil = stage.judge.fromS !== undefined && stage.judge.fromS > 0 ? stage.judge.fromS : null;
  const bandFrom = stage.judge.type === 'waveform' ? windowStartIndex(N, stage.durationS, stage.judge.fromS) : 0;
  const ripple = stage.judge.type === 'ripple' ? stage.judge : null;
  const avg = target.average;
  const judgeZoom = input.zoom === 'judge' && ripple !== null && avg !== undefined;
  // 実験室の時間の拡大(T126)。演出の予約(reserve)は全体のまま
  const labZoom = stage.lab === true && view?.time != null && input.trace !== 'reserve';
  const win = labZoom && view ? labTimeWindow(view, stage.durationS) : timeWindow(stage, judgeZoom ? 'judge' : 'full');
  // キャリアのある面(T219): 目標は包絡線の帯、出力・試しは区間ごとの最小〜最大(判定と同じ 200 区間)
  const envBands = !lab && stage.judge.type === 'envelope' && target.envelope ? target.envelope.map((e) => envelopeBand(e, stage.durationS)) : null;
  // 出力・直前・試し・オシロを縦の線の束(列ごとの最小〜最大)で描く面。キャリアのある面と、速い波の面(T307)
  const banded = envBands !== null || stage.fastWave === true;
  // 音響モードの実験室(T270)の出力は包絡線の塗りつぶし。点の読みは音の面と同じ(出さない)
  const labBands = lab && stage.labAudio === true;
  // 電圧の拡大は左の V の軸だけ(T184)。実験室とパズルの面(T256。判定区間を拡大している間は使わない)
  const voltDiv = (stage.lab === true || (canViewPuzzle(stage) && !judgeZoom)) && unit.label === 'V' ? (view?.volt?.div ?? null) : null;

  // 目標と出力の点列(全体なら 200 点、拡大なら判定区間の中だけ)
  const targets: Series[] = target.samples.map((t) =>
    judgeZoom ? clipSeries(t, stage.durationS, win.t0) : { t0: 0, t1: stage.durationS, values: t },
  );
  // 右の mA の軸: 右の測定点を 1 つでも出していれば出す(T155・T184)
  const anyRight = (ps: ProbeSet): boolean => ps.desc.some((_, p) => ps.side(p) === 'right' && !ps.hidden(p));
  const rightShown = anyRight(pr.out) || anyRight(pr.live);
  // 右の余白は、実験室はいつも(電流を出し隠ししても電流計を足しても枠の幅を変えない)、ほかの面は混ぜた面だけ
  const marginRight = stage.lab === true || mixed ? MARGIN_RIGHT_MIXED : MARGIN.right;
  const trace = { durationS: stage.durationS, points: N, win, judgeZoom, judgePoints: JUDGE_POINTS, envCols: stage.lab === true ? Math.max(2, Math.round(W - MARGIN.left - marginRight)) : banded ? ENVELOPE_BINS : null };
  // あなたの出力(実線)と直前の出力(灰色の線)に出す測定(T226)
  const { main, prev } = splitOutputs({ legacy: lab || lessonLegend, trace: input.trace, measured });
  const outputs: Series[] = main?.sim ? traceSeries(main.sim, main.probes, { ...trace, refined: input.refined }) : [];
  const prevHidden = input.hidePrevious === true;
  const prevs: Series[] = prev?.sim && !prevHidden ? traceSeries(prev.sim, prev.probes, trace) : [];
  // 試しの線(T67)。出力と同じ取り方
  // 隠していても(hideLive)凡例の項目は残す(押して出し直せるように)
  const lv = input.live;
  const liveOk = lv != null && lv.sim != null && issues.length === 0 && lv.judge?.short !== true;
  const liveHidden = input.hideLive === true;
  const lives: Series[] = lv?.sim && liveOk && !liveHidden ? traceSeries(lv.sim, lv.probes, trace) : [];
  const liveToggle = input.onToggleLive ? { hidden: liveHidden, toggle: input.onToggleLive } : undefined;
  const halves = target.samples.map((t) => (tolerance === null ? 0 : bandHalfWidth(t.subarray(bandFrom), tolerance)));
  const rippleHalf = ripple ? ripple.rippleMaxV / 2 : 0;
  const rippleBand = ripple && avg !== undefined ? ripple.tolerance * Math.abs(avg) : 0;
  /** その軸のプローブの、見えている出力・試しの値(内部値)。 */
  const onSide = <T>(items: readonly T[], side: AxisSide, ps: ProbeSet): T[] => items.filter((_, p) => !ps.hidden(p) && ps.side(p) === side);
  const inp = input.inputLine;
  const tv = !lab && !lessonLegend ? input.targetView : undefined; // 目標・許容幅の出し隠し(隠しても縦軸の範囲は変えない)
  const hideTarget = tv?.targetHidden === true;
  const hideBand = tv?.bandHidden === true;
  const inputShown = inp && !inp.hidden ? [inp.band.hi, inp.band.lo] : [];
  const scopes = scopeTraces(input.scopeLines, win, judgeZoom ? JUDGE_POINTS : N, stage.lab === true ? trace.envCols : stage.fastWave ? ENVELOPE_BINS : null); // オシロ(T257)。実験室は出力と同じ列ごとの最小・最大(T385)
  const own = channelScales(scopes, view, stage.lab === true); // CH ごとの縦軸(T386)
  inputShown.push(...scopeRangeSeries(scopes.filter((t) => !own.of(t.ch))));
  const shownOn = (side: AxisSide): ArrayLike<number>[] => [...onSide(outputs, side, pr.out), ...onSide(prevs, side, pr.out), ...onSide(lives, side, pr.live), ...(side === 'left' ? inputShown : [])].flatMap(rangeValues);
  const rangeOf = (side: AxisSide, scale: number): AutoRange =>
    autoRange({
      k: scale,
      targets: lab ? [] : (envBands?.map((b) => b.range) ?? target.samples).filter((_, p) => sideOf(p) === side && !hide(p)),
      halves: halves.filter((_, p) => sideOf(p) === side && !hide(p)),
      bandFrom,
      base: lab && side === 'left' && unit.label === 'V' ? labBaseRange(input.board ?? { parts: stage.fixedParts, wires: [] }) : null,
      ripple: ripple && avg !== undefined && sideOf(0) === side ? { average: avg, half: Math.max(rippleHalf, rippleBand) } : null,
      outputs: shownOn(side),
    });

  // 右の mA の軸(混ぜた面だけ)。範囲と目盛りは電流の値だけから(0 を含む)
  // 右の軸のプローブを全部隠したら、右の軸は出さない
  let right = rightShown ? rangeOf('right', rightUnit.scale) : null;
  // 縦軸の範囲: 判定区間の拡大 > 電圧の拡大(実験室・パズル) > 自動
  let { lo, hi, ticks: yTicks, clip } = leftRange({
    judge: judgeZoom && ripple && avg !== undefined ? { average: avg, rippleMaxV: ripple.rippleMaxV, tolerance: ripple.tolerance, ripple: measured?.judge?.ripple ?? null, values: [...targets.flatMap(rangeValues), ...shownOn('left')] } : null,
    view: voltDiv !== null ? view : undefined,
    shown: shownOn('left'),
    k,
    clipMarks: stage.lab === true,
    auto: () => rangeOf('left', k),
    grid: own.gridded ? { right } : null,
  });
  if (yTicks.length > 1 && voltDiv === null) {
    // 目盛りの端まで軸を伸ばして、一番上・下の目盛りが枠内に収まるようにする
    hi = Math.max(hi, yTicks[yTicks.length - 1]);
    lo = Math.min(lo, yTicks[0]);
  }
  // 右の軸の 0 mA を左の 0 V の高さにそろえる
  if (right) ({ left: { lo, hi, ticks: yTicks, clip }, right } = alignZeroAxes({ lo, hi, ticks: yTicks, clip }, right, voltDiv !== null || judgeZoom || own.gridded));

  const x0 = MARGIN.left;
  const x1 = W - marginRight;
  const y0 = H - MARGIN.bottom; // 下端
  // 凡例(単元の面で測定点が複数なら、線種の行 + 測定点の行。入りきらなければ行を増やし、枠の上を広げる)
  const lessonInput = {
    styles: styleSamples({ band: tolerance !== null || ripple !== null, out: main !== null, live: liveOk, liveToggle }),
    probes: target.samples.map((_, p) => ({ p, label: labelOf(p) })),
  };
  const lessonLayout = lessonLegend ? lessonLegendLayout(lessonInput, { x0, right: mixed ? x1 : W, firstLeft: input.legendLeft ?? 0, reserve: input.legendReserve ?? 0 }) : null;
  // 標準の凡例(実験室は測定点ごと。5 項目が入らなければ折り返す。T184)。右の軸があれば枠の右端まで(単位「mA」に重ねない)
  const items = lessonLayout ? [] : standardLegendItems({ lab, labBand: labBands, envelope: envBands !== null, band: tolerance !== null || ripple !== null, ripple: ripple !== null, measured: main !== null, previous: prev !== null, live: liveOk, probeLabels: outputs.map((_, p) => labelOf(p)), togglePrev: input.onTogglePrevious !== undefined, liveToggle, inputToggle: inp && { hidden: inp.hidden, toggle: inp.toggle }, targetToggle: tv && { hidden: tv.targetHidden, toggle: tv.toggleTarget }, bandToggle: tv && { hidden: tv.bandHidden, toggle: tv.toggleBand } }).concat(scopeLegendItems(scopes, stage.lab === true, labBands, (c) => own.of(c)?.div ?? null));
  const legendRight = right || stage.lab === true ? x1 : W; // 実験室は出し隠しで凡例の折り返しが変わらないように
  const stdLayout = lessonLayout ? null : placeLegend(items, x0, legendRight, input.legendLeft ?? 0, input.legendReserve ?? 0, stage.lab === true || stage.judge.type === 'logic'); // 論理はオシロ 2 本で切り替えボタンに届くので折り返す(T306)
  const y1 = legendTop(lessonLayout?.rows ?? stdLayout?.rows ?? 1); // 上端
  const span = Math.max(1e-12, win.t1 - win.t0);
  const XT = (sec: number): number => x0 + ((x1 - x0) * (sec - win.t0)) / span;
  /** 点列の i 番目の x 座標。 */
  const XS = (series: Series, i: number): number =>
    XT(series.t0 + ((series.t1 - series.t0) * i) / Math.max(1, series.values.length - 1));
  const Y = (v: number): number => y0 - ((y0 - y1) * (v * k - lo)) / (hi - lo);
  const YR = right ? (v: number): number => y0 - ((y0 - y1) * (v * rightUnit.scale - right.lo)) / (right.hi - right.lo) : Y;
  /** プローブ p の軸の、内部値 → 画面の y(ps は出力か試しの並び)。 */
  const yOf = (p: number, ps: ProbeSet = pr.out): ((v: number) => number) => (ps.side(p) === 'right' ? YR : Y);
  /** 軸の外の値は端に張り付ける(縦軸を切ったとき)。 */
  const ycOf = (p: number, ps: ProbeSet = pr.out): ((v: number) => number) => {
    const y = yOf(p, ps);
    return (v) => Math.min(y0, Math.max(y1, y(v)));
  };

  // 目盛り・格子(観測時間が 1 s 未満なら時間軸は ms。T92)
  const inMs = stage.lab === true && stage.durationS < 1;
  appendGrid(svg, { x0, x1, y0, y1, H, lo, hi, yTicks, yFixed: voltDiv !== null || own.gridded, win, xAt: XT, inMs, unitLabel: unit.label, timeDiv: labZoom ? (view?.time?.div ?? null) : null });
  // 右の軸の色は、出している右の測定点の 1 本目
  const firstRight = (ps: ProbeSet): number => ps.desc.findIndex((_, p) => ps.side(p) === 'right' && !ps.hidden(p));
  if (right) appendRightAxis(svg, { x1, y0, y1, lo: right.lo, hi: right.hi, ticks: right.ticks, unitLabel: rightUnit.label, probe: Math.max(0, firstRight(pr.out) >= 0 ? firstRight(pr.out) : firstRight(pr.live)) });

  // 直前の出力(灰色)は最背面: 直前の出力 → 帯・目標 → 出力・試しの線
  const data = appendDataLayer(svg, { x0, x1, y0, y1 }); // データの線は枠で切る(拡大してもはみ出さない)
  const pts = (series: Series, offset: number, y: (v: number) => number = Y): string[] =>
    envelopePoints(series, (i) => XS(series, i), y) ??
    Array.from({ length: series.values.length }, (_, i) => `${XS(series, i).toFixed(1)},${y(series.values[i] + offset).toFixed(1)}`);
  prevs.forEach((o, p) => {
    if (!hide(p)) data.append(s('polyline', { class: `g-prev probe-${p}`, points: pts(o, 0, ycOf(p)).join(' ') }));
  });

  // 判定しない区間(fromS より前)を薄く塗る(ripple・oscillation・fromS 付きの waveform)
  if (skipUntil !== null) {
    const xf = Math.min(x1, Math.max(x0, XT(skipUntil)));
    if (xf - x0 > 1) {
      data.append(
        s('rect', { class: 'g-skip', x: x0, y: y1, width: xf - x0, height: y0 - y1 }),
        // スイッチのラベル(下端)と重なるなら上端に出す
        s('text', { class: 'g-skip-text', x: (x0 + xf) / 2, y: marks.some((m) => m.t < skipUntil) ? y1 + 12 : y0 - 6, 'text-anchor': 'middle' }, '判定しない区間'),
      );
    }
  }
  // ripple の面: 判定区間に「平均 ± 許容」の帯とリップルの上限線を描く
  if (ripple && avg !== undefined && !hideBand) {
    const xf = Math.min(x1, Math.max(x0, XT(ripple.fromS)));
    data.append(
      s('rect', {
        class: 'g-band probe-0',
        x: xf,
        y: Y(avg + rippleBand),
        width: x1 - xf,
        height: Math.max(1, Y(avg - rippleBand) - Y(avg + rippleBand)),
      }),
    );
    for (const sign of [1, -1]) {
      const y = Y(avg + sign * rippleHalf);
      data.append(s('line', { class: 'g-ripple-limit', x1: xf, x2: x1, y1: y, y2: y }));
    }
  }

  // 許容幅の帯 → 目標(破線) → 出力(実線)
  targets.forEach((t, p) => {
    if (tolerance !== null && !hide(p) && !hideBand) {
      const b = bandFrom > 0 ? clipSeries(target.samples[p], stage.durationS, skipUntil ?? 0) : t;
      const upper = pts(b, halves[p], yOf(p));
      const lower = pts(b, -halves[p], yOf(p)).reverse();
      data.append(s('polygon', { class: `g-band probe-${p}`, points: [...upper, ...lower].join(' ') }));
    }
  });
  if (!lab && !hideTarget) {
    targets.forEach((t, p) => {
      if (hide(p)) return;
      const band = envBands?.[p];
      data.append(band ? envelopeBandPolygon(band, p, XS, yOf(p)) : s('polyline', { class: `g-target probe-${p}`, points: pts(t, 0, yOf(p)).join(' ') }));
    });
  }
  if (input.trace !== 'reserve') {
    outputs.forEach((o, p) => {
      if (hide(p)) return;
      data.append((labBands ? outputBandPolygon(o, p, XS, ycOf(p)) : null) ?? s('polyline', { class: `g-out probe-${p}${input.trace === 'ghost' ? ' ghost' : ''}`, points: pts(o, 0, ycOf(p)).join(' ') }));
    });
  }
  // オシロの線(出力の上)。演出の間は出力と同じく座標だけを返し、scope.ts が左から描く
  const scopeY = (v: number): number => Math.min(y0, Math.max(y1, Y(v)));
  const reserve = input.trace === 'reserve';
  const chY = (c: ScopeChannel): ((v: number) => number) => { const sc = own.of(c); return sc ? channelY(sc, y0, y1) : scopeY; };
  if (!reserve) for (const t of scopes) appendScopeLines(data, [t], (series) => pts(series, 0, chY(t.ch)), labBands ? (series, cls) => bandPolygon(series, cls, XS, chY(t.ch)) : undefined);
  appendZeroMarks(svg, scopes, own, { x0, y0, y1 });
  if (inp && !inp.hidden) data.append(...inputOutlines(inp.band, (series) => pts(series, 0))); // 入力の包絡線の輪郭(出力の上。塗りなし)
  // 試しの線(点線)。測定の線の上に重ねる
  lives.forEach((o, p) => {
    if (pr.live.hidden(p)) return;
    data.append(s('polyline', { class: `g-live probe-${p}`, points: pts(o, 0, ycOf(p, pr.live)).join(' ') }));
  });
  // 縦軸を切ったときの札(「↑ 1.2 kV」)。測定があれば演出中も出す
  if (outputs.length > 0 || lives.length > 0) {
    // 右の軸の札は左の軸の札の 1 行内側(T155)
    const clips: ClipMark[] = [{ clip, scale: k, unitKey: unit.label === 'mA' ? 'mA' : 'V', dy: 0 }];
    if (right) clips.push({ clip: right.clip, scale: rightUnit.scale, unitKey: 'mA', dy: 13 });
    appendClipMarks(svg, clips, { x1, y0, y1 });
  }

  // スイッチの時刻(縦の点線とラベル)
  for (const m of marks) {
    const x = XT(m.t);
    if (x < x0 || x > x1) continue;
    const nearRight = x > x1 - 60;
    svg.append(
      s('line', { class: 'g-switch', x1: x, x2: x, y1, y2: y0 }),
      s('text', { class: 'g-switch-text', x: nearRight ? x - 3 : x + 3, y: y0 - 4, 'text-anchor': nearRight ? 'end' : 'start' }, m.label),
    );
  }

  // 焼けた印(T136。測定の線のときだけ)
  const burn = main && input.trace !== 'ghost' ? burnMark(main.burned) : null;
  if (burn) appendBurnMark(svg, burn, { xAt: XT, x0, x1, y0, y1, switches: marks });

  // プローブが複数のときは線の近くにラベル(目標の右端の少し左、出力があればその線の近く)
  // 実験室は電流計の電流(目標の本数より後ろ)にも出す(T184)
  if (probeCount > 1 && !lessonLegend) {
    Array.from({ length: Math.max(targets.length, outputs.length) }, (_, p) => p).forEach((p) => {
      const series = outputs[p] ?? targets[p];
      if (!series || (lab && !outputs[p]) || hide(p)) return;
      const i = Math.round((series.values.length - 1) * 0.82);
      const y = yOf(p)(series.values[i]) - 7;
      svg.append(
        s(
          'text',
          { class: `g-label probe-${p}`, x: XS(series, i), y: Math.max(y1 + 8, Math.min(y0 - 4, y)), 'text-anchor': 'middle' },
          labelOf(p),
        ),
      );
    });
  }

  // 枠
  svg.append(s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));

  // 注意は「。」で区切って下から積む(幅に入らないため)
  (input.note?.split(/(?<=。)/) ?? []).reverse().forEach((line, i) => svg.append(s('text', { class: 'g-note', x: x0 + 4, y: y0 - 4 - i * 12 }, line)));

  // 検証エラーの文
  if (issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, issues[0]));
  }

  // 凡例(左上の小さな見本線 + 文字)。実験室は測定点ごとに 1 項目(T90)。電流は名前で出し隠しを覚える(T184)
  const onToggle = input.onToggleProbe;
  if (lessonLayout) appendLessonLegend(svg, lessonInput, lessonLayout, hide, onToggle);
  else if (stdLayout) appendLegend(svg, items, x0, legendRight, input.legendLeft ?? 0, input.legendReserve ?? 0, lab ? { hidden: hide, toggle: onToggle && ((p) => onToggle(p, pr.out.current(p))) } : input.onTogglePrevious && { hidden: () => prevHidden, toggle: input.onTogglePrevious }, stdLayout);

  // 時刻の線の点の読み(線と同じ点列を補う。縦の線の束の面は出さない)
  const valueAt = (p: number, t: number): { value: number; unit: string } | null => {
    const v = !banded && !labBands && outputs[p] && !hide(p) && input.trace !== 'reserve' ? seriesValueAt(outputs[p], t) : null;
    const u = sideOf(p) === 'right' ? rightUnit : unit;
    return v === null ? null : { value: v * u.scale, unit: u.label };
  };
  const paths = tracePaths({ outputs, hidden: hide, xs: XS, yc: (p) => ycOf(p), envelope: banded });
  return { n: (banded || labBands) && outputs[0] ? outputs[0].values.length * 2 : (outputs[0]?.values.length ?? N), paths, scopePaths: reserve ? scopes.flatMap((t) => scopePaths([t], XS, chY(t.ch))) : undefined, scopeFit: own.fit, xAt: XT, box: { x0, x1, y0, y1 }, win, yRange: { lo, hi }, yAt: (v) => voltToY(v, y0, y1, lo, hi), vAt: (y) => yToVolt(y, y0, y1, lo, hi), valueAt };
}
