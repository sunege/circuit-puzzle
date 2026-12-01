import type { SweepResult } from '../stages/labSweep';
import { s } from './board/svg';
import type { GraphGeometry, GraphInput } from './graph';
import { niceTicks } from './graphAxis';
import { hzTick, logTicks } from './graphSpectrum';
import { appendLegend, probeLegendItem } from './graphLegend';
import type { LegendItem } from './graphLegend';
import { isHidden } from './labView';

// 実験室の周波数特性(ボード線図。T131)。renderGraph の代わりに呼ぶ。上 2/3 が利得 [dB]、下 1/3 が位相 [度]。

/** 周波数特性の状態(測っていない・測っている・測り終えた)と、描くための元。 */
export interface BodeInput {
  status: 'idle' | 'running' | 'done';
  done: number;
  total: number;
  result: SweepResult | null;
  /** 測れない理由(あれば「測る」を押せない) */
  blocker: string | null;
  range: { fMin: number; fMax: number };
  onRun(): void;
}

const MARGIN = { left: 42, right: 14, top: 22, bottom: 24 };
const GAP = 18;
const DEFAULT_GAIN = { lo: -40, hi: 20 };

const minus = (x: number, digits: number): string => `${x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits)}`;

/** 周波数の読み(「159 Hz」「1.58 kHz」)。 */
export const bodeHz = (f: number): string => (f >= 1000 ? `${Number((f / 1000).toPrecision(3))} kHz` : `${Number(f.toPrecision(3))} Hz`);

/** タップの読み「159 Hz −3.07 dB −44.5°」(phase が null なら位相は出さない)。 */
export const bodeReadout = (f: number, db: number, phaseDeg: number | null): string => `${bodeHz(f)} ${minus(db, 2)} dB${phaseDeg === null ? '' : ` ${minus(phaseDeg, 1)}°`}`;

/** 利得の縦軸(目盛りは 10 dB か 20 dB ごと)。値がなければ既定。 */
export function gainRange(values: readonly number[]): { lo: number; hi: number; step: number } {
  const ok = values.filter((v) => Number.isFinite(v));
  if (ok.length === 0) return { ...DEFAULT_GAIN, step: 20 };
  let hi = Math.ceil((Math.max(...ok) + 0.5) / 10) * 10;
  let lo = Math.floor((Math.min(...ok) - 0.5) / 10) * 10;
  if (hi - lo < 20) lo = hi - 20;
  if (hi - lo > 120) lo = hi - 120;
  const step = hi - lo > 60 ? 20 : 10;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  return { lo, hi, step };
}

export function renderBodeGraph(svg: SVGSVGElement, input: GraphInput): GraphGeometry {
  const W = svg.clientWidth || 360;
  const H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren();

  const view = input.labView;
  const bode = input.bode;
  const result = bode?.status === 'done' ? bode.result : null;
  const log = view?.bodeAxis !== 'lin';
  const showPhase = view?.bodePhase !== false;
  const fMin = bode?.range.fMin ?? 10;
  const fMax = bode?.range.fMax ?? 10000;

  const x0 = MARGIN.left;
  const x1 = W - MARGIN.right;
  const y0 = H - MARGIN.bottom;
  const y1 = MARGIN.top;
  const total = y0 - y1;
  const gainBottom = showPhase ? y1 + ((total - GAP) * 2) / 3 : y0;
  const phaseTop = gainBottom + GAP;

  const X = (f: number): number => {
    if (log) return x0 + ((x1 - x0) * Math.log(Math.max(f, fMin) / fMin)) / Math.log(fMax / fMin);
    return x0 + ((x1 - x0) * Math.min(Math.max(f, 0), fMax)) / fMax;
  };
  const freqAt = (x: number): number => {
    const r = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
    return log ? fMin * Math.pow(fMax / fMin, r) : fMax * r;
  };

  const visible = (p: number): boolean => !isHidden(view, p);
  const gain = gainRange(result ? result.probes.flatMap((pr, p) => (visible(p) ? pr.db : [])) : []);
  const Yg = (db: number): number => Math.min(gainBottom, Math.max(y1, gainBottom - ((gainBottom - y1) * (db - gain.lo)) / (gain.hi - gain.lo)));
  const Yp = (deg: number): number => Math.min(y0, Math.max(phaseTop, y0 - ((y0 - phaseTop) * (deg + 180)) / 360));

  // 目盛り・格子
  const grid = s('g', { class: 'g-grid' });
  const hline = (y: number, label: string, cls = 'g-line'): void => {
    grid.append(s('line', { class: cls, x1: x0, x2: x1, y1: y, y2: y }), s('text', { class: 'g-tick', x: x0 - 5, y, 'text-anchor': 'end', 'dominant-baseline': 'central' }, label));
  };
  for (let v = gain.lo; v <= gain.hi + 1e-9; v += gain.step) hline(Yg(v), String(v), v === 0 ? 'g-zero' : 'g-line');
  if (showPhase) for (const d of [-180, -90, 0, 90, 180]) hline(Yp(d), `${d}`);
  const xTicks = log ? logTicks(fMin, fMax) : niceTicks(0, fMax, 5).filter((t) => t <= fMax * (1 + 1e-9));
  for (const t of xTicks) {
    const x = X(t);
    grid.append(s('line', { class: 'g-line v', x1: x, x2: x, y1, y2: y0 }), s('text', { class: 'g-tick', x, y: y0 + 12, 'text-anchor': 'middle' }, hzTick(t)));
  }
  grid.append(
    s('text', { class: 'g-unit', x: x0 - 5, y: y1 - 8, 'text-anchor': 'end' }, 'dB'),
    s('text', { class: 'g-unit', x: x1, y: H - 2, 'text-anchor': 'end' }, 'Hz'),
  );
  if (showPhase) grid.append(s('text', { class: 'g-unit', x: x1, y: phaseTop - 4, 'text-anchor': 'end' }, '位相(度)'));
  svg.append(grid);

  // 線と点
  const hit = s('rect', { class: 'g-spec-hit', x: x0, y: y1, width: x1 - x0, height: y0 - y1 });
  const vline = s('line', { class: 'g-spec-line', y1, y2: y0, style: 'display:none' });
  const readBg = s('rect', { class: 'g-spec-readout-bg', height: 16, rx: 3, style: 'display:none' });
  const read = s('text', { class: 'g-spec-readout', 'dominant-baseline': 'central', style: 'display:none' });
  const firstP = result ? result.probes.findIndex((_, p) => visible(p)) : -1;
  const pick = (clientX: number): void => {
    if (!result || firstP < 0) return;
    const f = freqAt(clientX - svg.getBoundingClientRect().left);
    let best = 0;
    result.freqs.forEach((q, i) => {
      if (Math.abs(X(q) - X(f)) < Math.abs(X(result.freqs[best]) - X(f))) best = i;
    });
    const pr = result.probes[firstP];
    const text = bodeReadout(result.freqs[best], pr.db[best], showPhase ? pr.phaseDeg[best] : null);
    const x = X(result.freqs[best]);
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
  svg.append(hit);

  if (result) {
    result.probes.forEach((pr, p) => {
      if (!visible(p)) return;
      const draw = (ys: readonly number[], Y: (v: number) => number, cls: string): void => {
        const pts = result.freqs.map((f, i) => `${X(f).toFixed(1)},${Y(ys[i]).toFixed(1)}`);
        svg.append(s('polyline', { class: `g-out probe-${p} ${cls}${input.trace === 'ghost' ? ' ghost' : ''}`, points: pts.join(' ') }));
        result.freqs.forEach((f, i) => svg.append(s('circle', { class: `g-bode-dot probe-${p}`, cx: X(f).toFixed(1), cy: Y(ys[i]).toFixed(1), r: 2 })));
      };
      draw(pr.db, Yg, 'g-bode-gain');
      if (showPhase) draw(pr.phaseDeg, Yp, 'g-bode-phase');
    });
  }
  svg.append(vline, readBg, read, s('rect', { class: 'g-frame', x: x0, y: y1, width: x1 - x0, height: gainBottom - y1 }));
  if (showPhase) svg.append(s('rect', { class: 'g-frame', x: x0, y: phaseTop, width: x1 - x0, height: y0 - phaseTop }));
  (input.note?.split(/(?<=。)/) ?? []).reverse().forEach((line, i) => svg.append(s('text', { class: 'g-note', x: x0 + 4, y: y0 - 4 - i * 12 }, line)));

  // 真ん中: 「測る」ボタン・進み具合・測れない理由
  const cx = (x0 + x1) / 2;
  const cy = (y1 + y0) / 2;
  if (input.issues.length > 0) {
    svg.append(s('text', { class: 'g-issue', x: cx, y: cy, 'text-anchor': 'middle' }, input.issues[0]));
  } else if (bode?.status === 'running') {
    svg.append(s('text', { class: 'g-bode-progress', x: cx, y: cy, 'text-anchor': 'middle', role: 'status' }, `測っています ${bode.done}/${bode.total}`));
  } else if (bode?.status !== 'done') {
    const blocked = bode?.blocker != null;
    const g = s('g', { class: `g-bode-run${blocked ? ' off' : ''}`, role: 'button', tabindex: blocked ? '-1' : '0', 'aria-label': '測る', 'aria-disabled': String(blocked) });
    g.append(s('rect', { x: cx - 40, y: cy - 16, width: 80, height: 32, rx: 8 }), s('text', { x: cx, y: cy, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, '測る'));
    g.addEventListener('pointerdown', (e) => e.stopPropagation());
    if (!blocked) {
      g.addEventListener('click', (e) => {
        e.stopPropagation();
        bode?.onRun();
      });
      g.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        bode?.onRun();
      });
    }
    svg.append(g);
    if (bode?.blocker) svg.append(s('text', { class: 'g-issue', x: cx, y: cy + 32, 'text-anchor': 'middle' }, bode.blocker));
  }

  // 凡例(押すと隠す)
  const items: LegendItem[] = result ? result.labels.map((label, p) => probeLegendItem(p, label)) : [];
  appendLegend(svg, items, x0, W, input.legendLeft ?? 0, input.legendReserve ?? 0, { hidden: (p) => isHidden(view, p), toggle: input.onToggleProbe });

  return {
    n: result?.freqs.length ?? 0,
    paths: [],
    xAt: () => x0,
    kind: 'bode',
    box: { x0, x1, y0, y1 },
    yAt: () => (y0 + y1) / 2,
    vAt: () => 0,
  };
}
