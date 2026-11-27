import type { Evaluation } from '../stages/evaluate';
import { errorDenominator, windowStartIndex } from '../judge/judge';
import type { Target } from '../judge/judge';
import { readProbe, sampleUniform } from '../sim/probe';
import type { BoardState } from '../board/model';
import { switchMarks } from './graphMarks';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';
import { formatQuantity } from './format';
export { formatRippleSummary, rippleParts, rippleSummary } from './graphSummary';
export type { RippleSummary } from './graphSummary';
export { switchMarks } from './graphMarks';
export type { SwitchMark } from './graphMarks';
import { clipSeries, fitOutputRange, JUDGE_TICKS, judgeYRange, labBaseRange, sampleWindow, timeWindow } from './graphRange';
import type { GraphZoom, Series } from './graphRange';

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
}

/** 描いたグラフの座標。演出(scope.ts)が輝点を走らせるのに使う。 */
export interface GraphGeometry {
  /** 横方向の点数(目標・出力とも)。 */
  n: number;
  /** プローブごとの出力の点(画面座標 [x0, y0, x1, y1, …])。測定がなければ空。 */
  paths: Float64Array[];
  /** 時刻 [s] → 画面の x(T83。時刻の線を重ねるのに使う)。 */
  xAt(t: number): number;
  /** 描画の枠(画面座標。y0 が下端、y1 が上端)。 */
  box: { x0: number; x1: number; y0: number; y1: number };
}

/** 縦軸の単位。電流プローブ(面 3)は mA、電圧は V。 */
export interface Unit {
  scale: number; // 内部値(V か A)にかけて表示値にする
  label: string;
}

export function unitOf(stage: StageDef): Unit {
  return stage.probes[0]?.kind === 'current' ? { scale: 1000, label: 'mA' } : { scale: 1, label: 'V' };
}

/** lo〜hi を 1・2・5 刻みの「きりのよい」目盛りで覆う。 */
export function niceTicks(lo: number, hi: number, maxCount = 5): number[] {
  const span = hi - lo;
  if (!(span > 0) || !Number.isFinite(span)) return [lo];
  const rough = span / Math.max(1, maxCount - 1);
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const f = rough / pow;
  const step = (f <= 1.5 ? 1 : f <= 3 ? 2 : f <= 7 ? 5 : 10) * pow;
  const ticks: number[] = [];
  const first = Math.ceil(lo / step - 1e-9) * step;
  for (let v = first; v <= hi + step * 1e-9; v += step) ticks.push(Number(v.toPrecision(10)));
  return ticks;
}

/** 許容幅の帯の半分の幅(目標の単位)。judge の誤差の分母と同じ決め方: 振り幅、なければ |平均|。 */
export function bandHalfWidth(target: ArrayLike<number>, tolerance: number): number {
  if (target.length === 0) return 0;
  return tolerance * errorDenominator(target).denom;
}

/** 縦軸を切ったときの札の値(1000 V 以上は kV、1000 mA 以上は A)。v は内部値(V か A)。 */
export function clipLabel(v: number, unit: 'V' | 'mA'): string {
  const shown = unit === 'mA' ? v * 1000 : v;
  if (Math.abs(shown) >= 1000) return `${Number((shown / 1000).toPrecision(2))} ${unit === 'mA' ? 'A' : 'kV'}`;
  return formatQuantity(v, unit);
}

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
const LEGEND_Y = 8;

function fmtTick(v: number): string {
  return String(Number(v.toPrecision(3)));
}

/** 目標・許容幅・出力を重ねたグラフを svg に描く。中身は毎回作り直す。 */
export function renderGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, target, measured } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const unit = unitOf(stage);
  const marks = switchMarks(stage, input.board);
  const k = unit.scale;
  const probeCount = target.samples.length;
  const issues = input.issues;
  const lab = stage.lab === true; // 実験室(T72): 目標・帯・判定区間は描かない
  const tolerance = !lab && stage.judge.type === 'waveform' ? stage.judge.tolerance : null;
  const N = target.samples[0]?.length ?? 200;
  // 判定しない区間の終わり(waveform の fromS・ripple・oscillation)。帯は fromS 以降の点だけに描く
  const skipUntil = stage.judge.fromS !== undefined && stage.judge.fromS > 0 ? stage.judge.fromS : null;
  const bandFrom = stage.judge.type === 'waveform' ? windowStartIndex(N, stage.durationS, stage.judge.fromS) : 0;
  const ripple = stage.judge.type === 'ripple' ? stage.judge : null;
  const avg = target.average;
  const judgeZoom = input.zoom === 'judge' && ripple !== null && avg !== undefined;
  const win = timeWindow(stage, judgeZoom ? 'judge' : 'full');

  // 目標と出力の点列(全体なら 200 点、拡大なら判定区間の中だけ)
  const targets: Series[] = target.samples.map((t) =>
    judgeZoom ? clipSeries(t, stage.durationS, win.t0) : { t0: 0, t1: stage.durationS, values: t },
  );
  const outputs: Series[] = [];
  if (measured?.sim) {
    const sim = measured.sim;
    measured.probes.forEach((p) => {
      const v = readProbe(sim, p);
      outputs.push(
        judgeZoom
          ? { t0: win.t0, t1: win.t1, values: sampleWindow(sim.times, v, win.t0, win.t1, JUDGE_POINTS) }
          : { t0: 0, t1: stage.durationS, values: sampleUniform(sim.times, v, N) },
      );
    });
  }

  // 試しの線(T67)。出力と同じ取り方
  const lives: Series[] = [];
  const lv = input.live;
  if (lv?.sim && issues.length === 0 && lv.judge?.short !== true) {
    const sim = lv.sim;
    lv.probes.forEach((p) => {
      const v = readProbe(sim, p);
      lives.push(
        judgeZoom
          ? { t0: win.t0, t1: win.t1, values: sampleWindow(sim.times, v, win.t0, win.t1, JUDGE_POINTS) }
          : { t0: 0, t1: stage.durationS, values: sampleUniform(sim.times, v, N) },
      );
    });
  }
  const halves = target.samples.map((t) => (tolerance === null ? 0 : bandHalfWidth(t.subarray(bandFrom), tolerance)));
  const rippleHalf = ripple ? ripple.rippleMaxV / 2 : 0;
  const rippleBand = ripple && avg !== undefined ? ripple.tolerance * Math.abs(avg) : 0;

  let lo = 0;
  let hi = 0;
  let yTicks: number[];
  let clip: { over: number | null; under: number | null } = { over: null, under: null };
  if (judgeZoom && ripple && avg !== undefined) {
    // 判定区間の拡大: 平均のまわりに絞る(0 は含めない)
    const r = judgeYRange({
      average: avg,
      rippleMaxV: ripple.rippleMaxV,
      tolerance: ripple.tolerance,
      ripple: measured?.judge?.ripple ?? null,
      values: [...targets, ...outputs, ...lives].map((x) => x.values),
    });
    lo = r.lo * k;
    hi = r.hi * k;
    yTicks = niceTicks(lo, hi, JUDGE_TICKS);
  } else {
    // 縦軸の範囲: 目標・帯・出力が収まり、0 を含む
    const grow = (v: number): void => {
      if (!Number.isFinite(v)) return;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    };
    if (lab) {
      const base = labBaseRange(input.board ?? { parts: stage.fixedParts, wires: [] });
      grow(base.lo);
      grow(base.hi);
    } else {
      target.samples.forEach((t, i) => {
        t.forEach((v, j) => {
          const half = j >= bandFrom ? halves[i] : 0;
          grow((v - half) * k);
          grow((v + half) * k);
        });
      });
    }
    if (ripple && avg !== undefined) {
      grow((avg + Math.max(rippleHalf, rippleBand)) * k);
      grow((avg - Math.max(rippleHalf, rippleBand)) * k);
    }
    // 出力が大きく外れるときは軸を切り、はみ出しを端の札で示す(T49)
    const fit = fitOutputRange(
      { lo, hi },
      [...outputs, ...lives].map((o) => Float64Array.from(o.values, (v) => v * k)),
    );
    ({ lo, hi } = fit);
    clip = { over: fit.overMax, under: fit.underMin };
    if (hi === lo) hi = lo + 1;
    const pad = (hi - lo) * 0.06;
    if (hi > 0 && clip.over === null) hi += pad;
    if (lo < 0 && clip.under === null) lo -= pad;
    yTicks = niceTicks(lo, hi, 5);
  }
  if (yTicks.length > 1) {
    // 目盛りの端まで軸を伸ばして、一番上・下の目盛りが枠内に収まるようにする
    hi = Math.max(hi, yTicks[yTicks.length - 1]);
    lo = Math.min(lo, yTicks[0]);
  }

  const x0 = MARGIN.left;
  const x1 = W - MARGIN.right;
  const y0 = H - MARGIN.bottom; // 下端
  const y1 = MARGIN.top; // 上端
  const span = Math.max(1e-12, win.t1 - win.t0);
  const XT = (sec: number): number => x0 + ((x1 - x0) * (sec - win.t0)) / span;
  /** 点列の i 番目の x 座標。 */
  const XS = (series: Series, i: number): number =>
    XT(series.t0 + ((series.t1 - series.t0) * i) / Math.max(1, series.values.length - 1));
  const Y = (v: number): number => y0 - ((y0 - y1) * (v * k - lo)) / (hi - lo);
  /** 軸の外の値は端に張り付ける(縦軸を切ったとき)。 */
  const YC = (v: number): number => Math.min(y0, Math.max(y1, Y(v)));

  // 目盛り・格子
  const grid = s('g', { class: 'g-grid' });
  for (const t of yTicks) {
    const y = y0 - ((y0 - y1) * (t - lo)) / (hi - lo);
    grid.append(
      s('line', { class: t === 0 ? 'g-zero' : 'g-line', x1: x0, x2: x1, y1: y, y2: y }),
      s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, fmtTick(t)),
    );
  }
  for (const t of niceTicks(win.t0, win.t1, 5)) {
    const x = XT(t);
    grid.append(
      s('line', { class: 'g-line v', x1: x, x2: x, y1, y2: y0 }),
      s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': 'middle' }, fmtTick(t)),
    );
  }
  grid.append(
    s('text', { class: 'g-unit', x: x0 - 5, y: y1 - 8, 'text-anchor': 'end' }, unit.label),
    s('text', { class: 'g-unit', x: x1, y: H - 2, 'text-anchor': 'end' }, 's'),
  );
  svg.append(grid);

  // 判定しない区間(fromS より前)を薄く塗る(ripple・oscillation・fromS 付きの waveform)
  if (skipUntil !== null) {
    const xf = Math.min(x1, Math.max(x0, XT(skipUntil)));
    if (xf - x0 > 1) {
      svg.append(
        s('rect', { class: 'g-skip', x: x0, y: y1, width: xf - x0, height: y0 - y1 }),
        // スイッチのラベル(下端)と重なるなら上端に出す
        s('text', { class: 'g-skip-text', x: (x0 + xf) / 2, y: marks.some((m) => m.t < skipUntil) ? y1 + 12 : y0 - 6, 'text-anchor': 'middle' }, '判定しない区間'),
      );
    }
  }
  // ripple の面: 判定区間に「平均 ± 許容」の帯とリップルの上限線を描く
  if (ripple && avg !== undefined) {
    const xf = Math.min(x1, Math.max(x0, XT(ripple.fromS)));
    svg.append(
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
      svg.append(s('line', { class: 'g-ripple-limit', x1: xf, x2: x1, y1: y, y2: y }));
    }
  }

  // 許容幅の帯 → 目標(破線) → 出力(実線)
  const pts = (series: Series, offset: number, y: (v: number) => number = Y): string[] =>
    Array.from({ length: series.values.length }, (_, i) => `${XS(series, i).toFixed(1)},${y(series.values[i] + offset).toFixed(1)}`);
  targets.forEach((t, p) => {
    if (tolerance !== null) {
      const b = bandFrom > 0 ? clipSeries(target.samples[p], stage.durationS, skipUntil ?? 0) : t;
      const upper = pts(b, halves[p]);
      const lower = pts(b, -halves[p]).reverse();
      svg.append(s('polygon', { class: `g-band probe-${p}`, points: [...upper, ...lower].join(' ') }));
    }
  });
  if (!lab) {
    targets.forEach((t, p) => {
      svg.append(s('polyline', { class: `g-target probe-${p}`, points: pts(t, 0).join(' ') }));
    });
  }
  if (input.trace !== 'reserve') {
    outputs.forEach((o, p) => {
      svg.append(s('polyline', { class: `g-out probe-${p}${input.trace === 'ghost' ? ' ghost' : ''}`, points: pts(o, 0, YC).join(' ') }));
    });
  }
  // 試しの線(点線)。測定の線の上に重ねる
  lives.forEach((o, p) => {
    svg.append(s('polyline', { class: `g-live probe-${p}`, points: pts(o, 0, YC).join(' ') }));
  });
  // 縦軸を切ったときの札(「↑ 1.2 kV」)。測定があれば演出中も出す
  if (outputs.length > 0 || lives.length > 0) {
    const unitKey = unit.label === 'mA' ? 'mA' : 'V';
    for (const [v, y, mark] of [
      [clip.over, y1 + 10, '↑'],
      [clip.under, y0 - 8, '↓'],
    ] as const) {
      if (v === null) continue;
      svg.append(s('text', { class: 'g-clip', x: x1 - 4, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, `${mark} ${clipLabel(v / k, unitKey)}`));
    }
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

  // プローブが複数のときは線の近くにラベル(目標の右端の少し左、出力があればその線の近く)
  if (probeCount > 1) {
    targets.forEach((t, p) => {
      const series = outputs[p] ?? t;
      if (lab && !outputs[p]) return;
      const i = Math.round((series.values.length - 1) * 0.82);
      const y = Y(series.values[i]) - 7;
      svg.append(
        s(
          'text',
          { class: `g-label probe-${p}`, x: XS(series, i), y: Math.max(y1 + 8, Math.min(y0 - 4, y)), 'text-anchor': 'middle' },
          stage.probes[p]?.label ?? `OUT${p + 1}`,
        ),
      );
    });
  }

  // 枠
  svg.append(s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));

  // 検証エラーの文
  if (issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, issues[0]));
  }

  // 凡例(左上の小さな見本線 + 文字)。右端の予約(拡大のトグル)に届くなら短い表記にする
  type LegendItem = { sample: (x: number) => SVGElement; text: string; width: number; short: string; shortWidth: number };
  const items: LegendItem[] = lab
    ? []
    : [{ sample: (x) => s('line', { class: 'g-target', x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y }), text: '目標', width: 34, short: '目標', shortWidth: 30 }];
  if (tolerance !== null || ripple) {
    items.push({ sample: (x) => s('rect', { class: 'g-band', x, y: LEGEND_Y - 5, width: 18, height: 10 }), text: '許容幅', width: 46, short: '許容幅', shortWidth: 40 });
  }
  if (ripple) {
    items.push({ sample: (x) => s('line', { class: 'g-ripple-limit', x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y }), text: 'リップル上限', width: 66, short: '上限', shortWidth: 30 });
  }
  if (measured) {
    items.push({ sample: (x) => s('line', { class: 'g-out', x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y }), text: 'あなたの出力', width: 80, short: '出力', shortWidth: 30 });
  }
  if (lives.length > 0) {
    items.push({ sample: (x) => s('line', { class: 'g-live', x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y }), text: 'いまの回路', width: 62, short: '試し', shortWidth: 26 });
  }
  const legendX = Math.max(x0, input.legendLeft ?? 0);
  const fullEnd = items.reduce((x, it) => x + 22 + it.width, legendX);
  const compact = fullEnd > W - (input.legendReserve ?? 0);
  const legend = s('g', { class: 'g-legend' });
  let lx = legendX;
  for (const it of items) {
    legend.append(it.sample(lx), s('text', { x: lx + 22, y: LEGEND_Y, 'dominant-baseline': 'central' }, compact ? it.short : it.text));
    lx += 22 + (compact ? it.shortWidth : it.width);
  }
  svg.append(legend);

  const paths = outputs.map((o) => {
    const n = o.values.length;
    const xy = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      xy[i * 2] = XS(o, i);
      xy[i * 2 + 1] = YC(o.values[i]);
    }
    return xy;
  });
  return { n: outputs[0]?.values.length ?? N, paths, xAt: XT, box: { x0, x1, y0, y1 } };
}
