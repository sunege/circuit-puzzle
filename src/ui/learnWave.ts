// 単元の波形の図(T151): 横は時間、縦は電圧(電流は mA)。印(縦・横の破線、点)を重ねる。T152 の「動かす」も waveSvg を使う。
import type { WaveFigure, WaveMark } from '../learn/types';
import { getLessonStage } from '../learn/stages';
import { waveFigureData, waveYRange } from '../learn/wave';
import type { WaveLine } from '../learn/wave';
import { s } from './board/svg';
import { h } from './dom';
import { WAVE_FONT, WAVE_H, WAVE_W, placeMarkTexts, plotFor, timeTicks, valueTicks } from './learnWavePlace';

export interface WaveSvgLine {
  values: ArrayLike<number>;
  kind: 'voltage' | 'current';
  label: string;
  /** main: 太い実線 / sub: 細め / faint: 薄く残す */
  style: 'main' | 'sub' | 'faint';
  /** 色の番号(0 は遊ぶ画面の出力の線、1・2 は 2・3 本目の測定点の線)。省くと並びの順 */
  color?: number;
}
export interface WaveSvgInput {
  startS?: number; // 横軸の左端(省くと 0)
  durationS: number;
  times: ArrayLike<number>;
  lines: WaveSvgLine[];
  range: { lo: number; hi: number };
  marks?: readonly WaveMark[];
  label?: string; // aria-label
}

const num = (x: number): string => String(Math.round(x * 10) / 10);

/** 線を何本でも描ける波形の svg。 */
export function waveSvg(input: WaveSvgInput): SVGSVGElement {
  const { lo, hi } = input.range;
  const kind = input.lines[0]?.kind ?? 'voltage';
  const vTicks = valueTicks(lo, hi, kind);
  const plot = plotFor(vTicks.map((v) => v.label)); // 0.005 V のように長い目盛りは枠を右へ寄せる
  const { x0, y0, x1, y1 } = plot;
  const startS = input.startS ?? 0;
  const px = (t: number): number => x0 + ((t - startS) / (input.durationS - startS)) * (x1 - x0);
  const py = (v: number): number => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
  const svg = s('svg', { class: 'wave-svg', viewBox: `0 0 ${WAVE_W} ${WAVE_H}`, role: 'img', 'aria-label': input.label ?? '時間のグラフ' });
  const text = (cls: string, x: number, y: number, anchor: string, content: string): SVGTextElement =>
    s('text', { class: cls, x, y, 'font-size': WAVE_FONT, 'text-anchor': anchor }, content);

  // 目盛りと格子
  for (const t of timeTicks(startS, input.durationS)) {
    const x = px(t.value);
    svg.append(s('line', { class: 'wv-grid', x1: x, x2: x, y1: y0, y2: y1 }));
    svg.append(text('wv-tick', x, y1 + 15, x < x0 + 6 ? 'start' : x > x1 - 6 ? 'end' : 'middle', t.label));
  }
  for (const v of vTicks) {
    const y = py(v.value);
    svg.append(s('line', { class: v.value === 0 ? 'wv-zero' : 'wv-grid', x1: x0, x2: x1, y1: y, y2: y }));
    svg.append(s('text', { class: 'wv-tick', x: x0 - 5, y, 'font-size': WAVE_FONT, 'text-anchor': 'end', 'dominant-baseline': 'central' }, v.label));
  }
  svg.append(text('wv-axis', x1, WAVE_H - 4, 'end', '時間(秒)'));
  if (lo < 0) svg.append(s('line', { class: 'wv-zero', x1: x0, x2: x1, y1: py(0), y2: py(0) }));

  // 印の破線(線より先に)
  const marks = input.marks ?? [];
  for (const m of marks) {
    if (m.t !== undefined) svg.append(s('line', { class: 'wv-mark', x1: px(m.t), x2: px(m.t), y1: m.v !== undefined ? py(m.v) : y0, y2: y1 }));
    if (m.v !== undefined) svg.append(s('line', { class: 'wv-mark', x1: m.t !== undefined ? px(m.t) : x0, x2: m.t !== undefined ? x0 : x1, y1: py(m.v), y2: py(m.v) }));
  }

  // 線(faint → sub → main の順に重ねる)
  const order = { faint: 0, sub: 1, main: 2 } as const;
  input.lines
    .map((l, i) => ({ l, i }))
    .sort((a, b) => order[a.l.style] - order[b.l.style])
    .forEach(({ l, i }) => {
      const c = Math.min(l.color ?? i, 3);
      const d = Array.from(l.values, (v, k) => `${k === 0 ? 'M' : 'L'}${num(px(input.times[k] ?? 0))} ${num(py(v))}`).join('');
      svg.append(s('path', { class: `wv-line c${c} ${l.style}`, d }));
    });

  // 印の点と文字
  const avoid = input.lines.map((l) => Array.from(l.values, (v, k) => ({ x: px(input.times[k] ?? 0), y: py(v) })));
  const placed = placeMarkTexts(marks, { px, py }, plot, WAVE_W, WAVE_FONT, avoid);
  marks.forEach((m, i) => {
    if (m.t !== undefined && m.v !== undefined) svg.append(s('circle', { class: 'wv-dot', cx: px(m.t), cy: py(m.v), r: 4 }));
    const p = placed[i];
    if (p) svg.append(text('wv-mark-text', p.x, p.y, p.anchor, m.text));
  });
  return svg;
}

/** 線の見本と label(2 本以上のときの凡例) */
export function waveLegendEl(lines: readonly Pick<WaveSvgLine, 'label' | 'color'>[]): HTMLElement {
  return h(
    'ul',
    { class: 'wave-legend' },
    ...lines.map((l, i) => h('li', {}, h('span', { class: `wave-sample c${Math.min(l.color ?? i, 3)}`, 'aria-hidden': 'true' }), l.label)),
  );
}

function figureLines(lines: readonly WaveLine[]): WaveSvgLine[] {
  return lines.map((l, i) => ({ values: l.values, kind: l.kind, label: l.label, style: i === 0 ? 'main' : 'sub', color: i }));
}

export function waveFigureEl(fig: WaveFigure): HTMLElement {
  const data = waveFigureData(getLessonStage(fig.stage), fig);
  const lines = figureLines(data.lines);
  const range = waveYRange(data.lines, fig.marks);
  const label = `時間のグラフ(${data.startS}〜${data.durationS} 秒)${fig.marks?.map((m) => `、${m.text}`).join('') ?? ''}`;
  const svg = waveSvg({ startS: data.startS, durationS: data.durationS, times: data.times, lines, range, marks: fig.marks, label });
  return h(
    'figure',
    { class: 'learn-figure learn-wave' },
    svg,
    lines.length > 1 ? waveLegendEl(lines) : null,
    fig.caption ? h('figcaption', { class: 'learn-figure-caption' }, fig.caption) : null,
  );
}
