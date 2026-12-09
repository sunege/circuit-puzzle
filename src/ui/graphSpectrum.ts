import { labSourceHzMax } from '../stages/lab';
import { readProbe } from '../sim/probe';
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { niceTicks, unitOf } from './graph';
import { appendLegend, probeLegendItem } from './graphLegend';
import type { LegendItem } from './graphLegend';
import { formatTime, formatDuration } from './format';
import { isHidden, spectrumWindow } from './labView';
import { dbv, nyquist, spectrum, spectrumPeak } from './spectrum';
import type { Spectrum } from './spectrum';

// 実験室のスペクトル表示(T130)。renderGraph の代わりに呼ぶ。区間は fftSpan が null なら波形で見えている区間(T126)、
// そうでなければ今の時刻(input.timeS)のまわり(T278)。測定点は見えているもの(T125)。

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
const N = 8192;
const DB_RANGE = 80;

/** グラフの上に小さく出す区間の説明(「t = 300 ms のまわり 50 ms」「0〜600 ms の全体」。T278)。 */
export function spectrumSpanLabel(win: { t0: number; t1: number }, durationS: number, around: boolean): string {
  if (!around) return `${formatTime(win.t0, durationS, true).replace(/ (m?s)$/, '')}〜${formatTime(win.t1, durationS, true)} の全体`;
  return `t = ${formatTime((win.t0 + win.t1) / 2, durationS, true)} のまわり ${formatDuration(win.t1 - win.t0)}`;
}

/** x を超える最小の 1-2-5。 */
export function ceil125(x: number): number {
  if (!(x > 0)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  for (const m of [1, 2, 5, 10]) if (m * e >= x * (1 - 1e-9)) return m * e;
  return 10 * e;
}

/** 周波数の目盛りの文字(「10」「1k」)。 */
export const hzTick = (f: number): string => (f >= 1000 ? `${Number((f / 1000).toPrecision(3))}k` : String(Number(f.toPrecision(3))));

/** タップの読み「50.0 Hz 5.00 V(14.0 dBV)」。 */
export function spectrumReadout(f: number, a: number, unit: string): string {
  const hz = f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${f.toFixed(1)} Hz`;
  return `${hz} ${a.toFixed(2)} ${unit}(${dbv(a).toFixed(1)} dB${unit})`;
}

/** 対数軸の目盛り(10 の累乗。2 本に満たなければ 1-2-5)。 */
export function logTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    const v = Math.pow(10, e);
    if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
  }
  if (out.length >= 2) return out;
  const fine: number[] = [];
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) {
      const v = m * Math.pow(10, e);
      if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) fine.push(v);
    }
  }
  return fine;
}

/** スペクトルのグラフを svg に描く。geometry.kind は 'spectrum'。 */
export function renderSpectrumGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const { stage, measured } = input;
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const view = input.labView;
  const log = view?.freqAxis !== 'lin';
  const db = view?.vAxis !== 'v';
  const unit = unitOf(stage);
  const k = unit.scale;
  const win = view ? spectrumWindow(view, stage.durationS, input.timeS ?? stage.durationS) : { t0: 0, t1: stage.durationS };
  const around = view !== undefined && view.fftSpan !== null && view.fftSpan < stage.durationS;
  const sim = input.trace !== 'reserve' ? measured?.sim : null;
  const labels = measured?.probeLabels ?? [];
  const labelOf = (p: number): string => labels[p] ?? `OUT${p + 1}`;

  // 測定点ごとのスペクトル(隠したものは null)
  const sps: (Spectrum | null)[] = measured && sim ? measured.probes.map((pr, p) => (isHidden(view, p) || pr.kind !== 'voltage' ? null : spectrum(sim.times, readProbe(sim, pr), win.t0, win.t1, N))) : [];
  const df = sps.find((x) => x !== null)?.df ?? (win.t1 > win.t0 ? 1 / (win.t1 - win.t0) : 1);
  const dtSim = sim && sim.times.length > 1 ? sim.times[1] - sim.times[0] : 0;
  const ny = dtSim > 0 ? nyquist(dtSim, df, N) : (N / 2) * df;
  const src = input.board ? labSourceHzMax(input.board) : 0;
  const top = Math.max(df * 2, src > 0 ? Math.min(ny, ceil125(src * 20)) : ny);
  const kMax = Math.max(1, Math.min(N / 2, Math.floor(top / df + 1e-9)));

  const x0 = MARGIN.left;
  const x1 = W - MARGIN.right;
  const y0 = H - MARGIN.bottom;
  const y1 = MARGIN.top;
  const fLo = log ? df : 0;
  const X = (f: number): number => {
    const ff = Math.max(f, fLo);
    return log ? x0 + ((x1 - x0) * Math.log(ff / fLo)) / Math.log(top / fLo) : x0 + ((x1 - x0) * ff) / top;
  };
  const freqAt = (x: number): number => {
    const r = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
    return log ? fLo * Math.pow(top / fLo, r) : top * r;
  };

  // 縦軸
  let peakAmp = 0;
  for (const sp of sps) if (sp) for (let i = 1; i <= kMax; i++) peakAmp = Math.max(peakAmp, sp.amp[i] * k);
  let vTop: number;
  let vBottom: number;
  let yTicks: number[];
  if (db) {
    vTop = peakAmp > 0 ? Math.ceil(dbv(peakAmp) / 10) * 10 : 0;
    vBottom = vTop - DB_RANGE;
    yTicks = Array.from({ length: DB_RANGE / 20 + 1 }, (_, i) => vBottom + i * 20);
  } else {
    vBottom = 0;
    vTop = peakAmp > 0 ? peakAmp * 1.1 : 1;
    yTicks = niceTicks(0, vTop, 5);
  }
  const Y = (a: number): number => {
    const v = db ? dbv(a) : a;
    return Math.min(y0, Math.max(y1, y0 - ((y0 - y1) * (v - vBottom)) / (vTop - vBottom)));
  };
  const Yv = (v: number): number => y0 - ((y0 - y1) * (v - vBottom)) / (vTop - vBottom);

  // 目盛り・格子
  const grid = s('g', { class: 'g-grid' });
  for (const t of yTicks) {
    const y = Yv(t);
    grid.append(
      s('line', { class: t === 0 && !db ? 'g-zero' : 'g-line', x1: x0, x2: x1, y1: y, y2: y }),
      s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, String(Number(t.toPrecision(3)))),
    );
  }
  const xTicks = log ? logTicks(fLo, top) : niceTicks(0, top, 5).filter((t) => t <= top * (1 + 1e-9));
  for (const t of xTicks) {
    const x = X(t);
    grid.append(s('line', { class: 'g-line v', x1: x, x2: x, y1, y2: y0 }), s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': 'middle' }, hzTick(t)));
  }
  grid.append(
    s('text', { class: 'g-unit', x: x0 - 5, y: y1 - 8, 'text-anchor': 'end' }, db ? `dB${unit.label}` : unit.label),
    s('text', { class: 'g-unit', x: x1, y: H - 2, 'text-anchor': 'end' }, 'Hz'),
  );
  svg.append(grid);

  // タップ・なぞるとその周波数の縦線と読み(見えている最初の測定点)
  const hit = s('rect', { class: 'g-spec-hit', x: x0, y: y1, width: x1 - x0, height: y0 - y1 });
  const vline = s('line', { class: 'g-spec-line', y1, y2: y0, style: 'display:none' });
  const readBg = s('rect', { class: 'g-spec-readout-bg', height: 16, rx: 3, style: 'display:none' });
  const read = s('text', { class: 'g-spec-readout', 'dominant-baseline': 'central', style: 'display:none' });
  const first = sps.find((x) => x !== null) ?? null;
  const pick = (clientX: number): void => {
    if (!first) return;
    const pk = spectrumPeak(first, freqAt(clientX - svg.getBoundingClientRect().left));
    const x = X(pk.f);
    const text = spectrumReadout(pk.f, pk.a * k, unit.label);
    const w = text.length * 6.2 + 10;
    const left = x + 6 + w > x1 ? x - 6 - w : x + 6;
    vline.setAttribute('x1', x.toFixed(1));
    vline.setAttribute('x2', x.toFixed(1));
    readBg.setAttribute('x', left.toFixed(1));
    readBg.setAttribute('y', String(y1 + 3));
    readBg.setAttribute('width', w.toFixed(1));
    read.setAttribute('x', (left + 5).toFixed(1));
    read.setAttribute('y', String(y1 + 11));
    read.textContent = text;
    for (const el of [vline, readBg, read]) el.style.display = '';
  };
  let dragging = false;
  hit.addEventListener('pointerdown', (e) => {
    dragging = true;
    try {
      hit.setPointerCapture(e.pointerId);
    } catch {
      /* 取れなくてもよい */
    }
    pick(e.clientX);
  });
  hit.addEventListener('pointermove', (e) => dragging && pick(e.clientX));
  const end = (): void => {
    dragging = false;
  };
  hit.addEventListener('pointerup', end);
  hit.addEventListener('pointercancel', end);

  // 線
  sps.forEach((sp, p) => {
    if (!sp) return;
    const pts: string[] = [];
    for (let i = 1; i <= kMax; i++) pts.push(`${X(i * sp.df).toFixed(1)},${Y(sp.amp[i] * k).toFixed(1)}`);
    svg.append(s('polyline', { class: `g-out probe-${p}${input.trace === 'ghost' ? ' ghost' : ''}`, points: pts.join(' ') }));
  });
  svg.append(hit, vline, readBg, read, s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: y0 - y1 }));
  svg.append(s('text', { class: 'g-note g-spec-span', x: x1 - 4, y: y1 + 11, 'text-anchor': 'end' }, spectrumSpanLabel(win, stage.durationS, around)));
  (input.note?.split(/(?<=。)/) ?? []).reverse().forEach((line, i) => svg.append(s('text', { class: 'g-note', x: x0 + 4, y: y0 - 4 - i * 12 }, line)));
  if (input.issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: (x0 + x1) / 2, y: (y0 + y1) / 2, 'text-anchor': 'middle' }, input.issues[0]));
  }

  // 凡例(波形と同じ。押すと隠す)
  const items: LegendItem[] = [];
  if (measured) measured.probes.forEach((pr, p) => pr.kind === 'voltage' && items.push(probeLegendItem(p, labelOf(p)))); // 電流は出さない(T183)
  appendLegend(svg, items, x0, W, input.legendLeft ?? 0, input.legendReserve ?? 0, { hidden: (p) => isHidden(view, p), toggle: input.onToggleProbe });

  return {
    n: kMax,
    paths: [],
    xAt: () => x0,
    kind: 'spectrum',
    box: { x0, x1, y0, y1 },
    yAt: () => (y0 + y1) / 2,
    vAt: () => 0,
  };
}
