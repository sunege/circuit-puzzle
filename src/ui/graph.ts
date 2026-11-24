import type { Evaluation } from '../stages/evaluate';
import type { Target } from '../judge/judge';
import { readProbe, sampleUniform } from '../sim/probe';
import type { StageDef } from '../stages/types';
import { s } from './board/svg';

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
}

/** 描いたグラフの座標。演出(scope.ts)が輝点を走らせるのに使う。 */
export interface GraphGeometry {
  /** 横方向の点数(目標・出力とも)。 */
  n: number;
  /** プローブごとの出力の点(画面座標 [x0, y0, x1, y1, …])。測定がなければ空。 */
  paths: Float64Array[];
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
  const n = target.length;
  if (n === 0) return 0;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = target[i];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  const mean = sum / n;
  let denom = max - min;
  if (!(denom >= 1e-6 * Math.max(1, Math.abs(mean)))) denom = Math.abs(mean);
  if (denom === 0 || !Number.isFinite(denom)) denom = 1;
  return tolerance * denom;
}

export interface RippleSummary {
  average: number;
  targetAverage: number;
  ripple: number;
  rippleMax: number;
  averageOk: boolean;
  rippleOk: boolean;
}

/** ripple の面の「平均」と「リップル」の表示用の値。ripple でない面・判定がない(検証エラー)ときは null。 */
export function rippleSummary(stage: StageDef, target: Target, evaluation: Evaluation): RippleSummary | null {
  const spec = stage.judge;
  const result = evaluation.judge;
  if (spec.type !== 'ripple' || !result || target.average === undefined) return null;
  if (result.average === undefined || result.ripple === undefined) return null;
  return {
    average: result.average,
    targetAverage: target.average,
    ripple: result.ripple,
    rippleMax: spec.rippleMaxV,
    averageOk: result.error <= spec.tolerance,
    rippleOk: result.ripple <= spec.rippleMaxV,
  };
}

/** 「平均 4.05 V(目標 4.06 V)✓」「リップル 0.33 V(上限 0.4 V)✓」の 2 項目。条件を満たした項目に ✓、満たさない項目に ✗。 */
export function rippleParts(r: RippleSummary): { text: string; ok: boolean }[] {
  const v = (x: number): string => `${Number(x.toPrecision(3))} V`;
  return [
    { text: `平均 ${v(r.average)}(目標 ${v(r.targetAverage)})${r.averageOk ? '✓' : '✗'}`, ok: r.averageOk },
    { text: `リップル ${v(r.ripple)}(上限 ${v(r.rippleMax)})${r.rippleOk ? '✓' : '✗'}`, ok: r.rippleOk },
  ];
}

export function formatRippleSummary(r: RippleSummary): string {
  return rippleParts(r)
    .map((p) => p.text)
    .join('・');
}

export interface SwitchMark {
  t: number;
  label: string;
}

/** グラフに縦線を引くスイッチの時刻。同じ時刻は 1 本にまとめる。 */
export function switchMarks(stage: StageDef): SwitchMark[] {
  const marks: SwitchMark[] = [];
  for (const e of stage.switchEvents?.switch ?? []) marks.push({ t: e.t, label: e.closed ? 'スイッチ ON' : 'スイッチ OFF' });
  for (const e of stage.switchEvents?.spdt ?? []) marks.push({ t: e.t, label: '切替' });
  return marks.sort((a, b) => a.t - b.t);
}

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };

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
  const k = unit.scale;
  const probeCount = target.samples.length;
  const issues = input.issues;
  const tolerance = stage.judge.type === 'waveform' ? stage.judge.tolerance : null;
  const N = target.samples[0]?.length ?? 200;

  // 出力(あれば 200 点に間引く)
  const outputs: Float64Array[] = [];
  if (measured?.sim) {
    const sim = measured.sim;
    measured.probes.forEach((p) => outputs.push(sampleUniform(sim.times, readProbe(sim, p), N)));
  }

  // 縦軸の範囲: 目標・帯・出力が収まり、0 を含む
  let lo = 0;
  let hi = 0;
  const grow = (v: number): void => {
    if (!Number.isFinite(v)) return;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  };
  const halves = target.samples.map((t) => (tolerance === null ? 0 : bandHalfWidth(t, tolerance)));
  target.samples.forEach((t, i) => {
    for (const v of t) {
      grow((v - halves[i]) * k);
      grow((v + halves[i]) * k);
    }
  });
  const ripple = stage.judge.type === 'ripple' ? stage.judge : null;
  const avg = target.average;
  const rippleHalf = ripple ? ripple.rippleMaxV / 2 : 0;
  const rippleBand = ripple && avg !== undefined ? ripple.tolerance * Math.abs(avg) : 0;
  if (ripple && avg !== undefined) {
    grow((avg + Math.max(rippleHalf, rippleBand)) * k);
    grow((avg - Math.max(rippleHalf, rippleBand)) * k);
  }
  for (const o of outputs) for (const v of o) grow(v * k);
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.06;
  if (hi > 0) hi += pad;
  if (lo < 0) lo -= pad;
  const yTicks = niceTicks(lo, hi, 5);
  if (yTicks.length > 1) {
    // 目盛りの端まで軸を伸ばして、一番上・下の目盛りが枠内に収まるようにする
    hi = Math.max(hi, yTicks[yTicks.length - 1]);
    lo = Math.min(lo, yTicks[0]);
  }

  const x0 = MARGIN.left;
  const x1 = W - MARGIN.right;
  const y0 = H - MARGIN.bottom; // 下端
  const y1 = MARGIN.top; // 上端
  const X = (i: number): number => x0 + ((x1 - x0) * i) / Math.max(1, N - 1);
  const Y = (v: number): number => y0 - ((y0 - y1) * (v * k - lo)) / (hi - lo);

  // 目盛り・格子
  const grid = s('g', { class: 'g-grid' });
  for (const t of yTicks) {
    const y = y0 - ((y0 - y1) * (t - lo)) / (hi - lo);
    grid.append(
      s('line', { class: t === 0 ? 'g-zero' : 'g-line', x1: x0, x2: x1, y1: y, y2: y }),
      s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, fmtTick(t)),
    );
  }
  const xTicks = niceTicks(0, stage.durationS, 5);
  for (const t of xTicks) {
    const x = x0 + ((x1 - x0) * t) / stage.durationS;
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

  const XT = (sec: number): number => x0 + ((x1 - x0) * sec) / stage.durationS;

  // ripple の面: 判定しない区間(fromS より前)を薄く塗り、判定区間に「平均 ± 許容」の帯とリップルの上限線を描く
  if (ripple && avg !== undefined) {
    const xf = Math.min(x1, Math.max(x0, XT(ripple.fromS)));
    svg.append(
      s('rect', { class: 'g-skip', x: x0, y: y1, width: xf - x0, height: y0 - y1 }),
      s('text', { class: 'g-skip-text', x: (x0 + xf) / 2, y: y0 - 6, 'text-anchor': 'middle' }, '判定しない区間'),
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
  const pts = (series: ArrayLike<number>, offset: number): string[] =>
    Array.from({ length: series.length }, (_, i) => `${X(i).toFixed(1)},${Y(series[i] + offset).toFixed(1)}`);
  target.samples.forEach((t, p) => {
    if (tolerance !== null) {
      const upper = pts(t, halves[p]);
      const lower = pts(t, -halves[p]).reverse();
      svg.append(s('polygon', { class: `g-band probe-${p}`, points: [...upper, ...lower].join(' ') }));
    }
  });
  target.samples.forEach((t, p) => {
    svg.append(s('polyline', { class: `g-target probe-${p}`, points: pts(t, 0).join(' ') }));
  });
  if (input.trace !== 'reserve') {
    outputs.forEach((o, p) => {
      svg.append(s('polyline', { class: `g-out probe-${p}${input.trace === 'ghost' ? ' ghost' : ''}`, points: pts(o, 0).join(' ') }));
    });
  }

  // スイッチの時刻(縦の点線とラベル)
  for (const m of switchMarks(stage)) {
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
    target.samples.forEach((t, p) => {
      const series = outputs[p] ?? t;
      const i = Math.round(N * 0.82);
      const y = Y(series[i]) - 7;
      svg.append(
        s(
          'text',
          { class: `g-label probe-${p}`, x: X(i), y: Math.max(y1 + 8, Math.min(y0 - 4, y)), 'text-anchor': 'middle' },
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

  // 凡例(左上の小さな見本線 + 文字)
  const legend = s('g', { class: 'g-legend' });
  let lx = x0;
  const ly = 8;
  const item = (sample: SVGElement, text: string, width: number): void => {
    legend.append(sample, s('text', { x: lx + 22, y: ly, 'dominant-baseline': 'central' }, text));
    lx += 22 + width;
  };
  item(s('line', { class: 'g-target', x1: lx, x2: lx + 18, y1: ly, y2: ly }), '目標', 34);
  if (tolerance !== null || ripple) item(s('rect', { class: 'g-band', x: lx, y: ly - 5, width: 18, height: 10 }), '許容幅', 46);
  if (ripple) item(s('line', { class: 'g-ripple-limit', x1: lx, x2: lx + 18, y1: ly, y2: ly }), 'リップル上限', 66);
  if (measured) item(s('line', { class: 'g-out', x1: lx, x2: lx + 18, y1: ly, y2: ly }), 'あなたの出力', 80);
  svg.append(legend);

  const paths = outputs.map((o) => {
    const xy = new Float64Array(o.length * 2);
    for (let i = 0; i < o.length; i++) {
      xy[i * 2] = X(i);
      xy[i * 2 + 1] = Y(o[i]);
    }
    return xy;
  });
  return { n: N, paths };
}
