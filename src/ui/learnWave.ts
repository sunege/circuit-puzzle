// 単元の波形の図(T151): 横は時間、縦は電圧(電流は mA)。印(縦・横の破線、点)を重ねる。T152 の「動かす」も waveSvg を使う。
import type { WaveFigure, WaveMark, WaveSpan } from '../learn/types';
import { getLessonStage } from '../learn/stages';
import { sampleAt, sliceLine, waveFigureData, waveSlope, waveYRange } from '../learn/wave';
import type { WaveData, WaveLine } from '../learn/wave';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';
import { WAVE_FONT, WAVE_H, WAVE_W, clipTangent, placeAreaText, placeMarkTexts, plotFor, timeTicks, valueTicks } from './learnWavePlace';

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
  /** 接線(T316)。line は lines の番号、v は時刻 t の値、slope は 1 秒あたりの変化 */
  tangents?: readonly { line: number; t: number; v: number; slope: number; text?: string }[];
  /** 線と 0 の間の塗り(T316) */
  areas?: readonly { line: number; from: number; to: number; text?: string }[];
  /** 跳びの矢印(上の端 to と下の端 from を結ぶ両矢印) */
  spans?: readonly WaveSpan[];
  label?: string; // aria-label
}

const num = (x: number): string => String(Math.round(x * 10) / 10);
type Point = { x: number; y: number };
const pathOf = (pts: readonly Point[]): string => pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${num(p.x)} ${num(p.y)}`).join('');
const colorOf = (l: WaveSvgLine | undefined, i: number): number => Math.min(l?.color ?? i, 3);

/** a から b まで 2 px ごとの点(札が接線に重ならないようにするため) */
function dense(a: Point, b: Point): Point[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
  return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
}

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
  for (const t of timeTicks(startS, input.durationS, plot)) {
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

  // 塗り(線と 0 の間。線より先に)
  const baseY = py(Math.min(hi, Math.max(lo, 0)));
  const areas = (input.areas ?? []).flatMap((a) => {
    const line = input.lines[a.line];
    if (!line) return [];
    const top = sliceLine(input.times, line.values, Math.max(startS, a.from), Math.min(input.durationS, a.to)).map((p) => ({ x: px(p.t), y: py(Math.min(hi, Math.max(lo, p.v))) }));
    const d = `${pathOf(top)}L${num(top[top.length - 1]!.x)} ${num(baseY)}L${num(top[0]!.x)} ${num(baseY)}Z`;
    svg.append(s('path', { class: `wv-area c${colorOf(line, a.line)}`, d }));
    return [{ top, text: a.text }];
  });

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
      const d = pathOf(Array.from(l.values, (v, k) => ({ x: px(input.times[k] ?? 0), y: py(v) })));
      svg.append(s('path', { class: `wv-line c${colorOf(l, i)} ${l.style}`, d }));
    });

  // 跳びの両矢印(線の上に重ねる)。札は矢印の右、上から 1/4 のあたり
  for (const sp of input.spans ?? []) {
    const x = px(sp.t);
    const [ya, yb] = [py(sp.to), py(sp.from)];
    const head = 5;
    svg.append(s('line', { class: 'wv-span', x1: x, x2: x, y1: ya, y2: yb }));
    svg.append(s('path', { class: 'wv-span-head', d: `M${num(x - 3)} ${num(ya + head)}L${num(x)} ${num(ya)}L${num(x + 3)} ${num(ya + head)}M${num(x - 3)} ${num(yb - head)}L${num(x)} ${num(yb)}L${num(x + 3)} ${num(yb - head)}` }));
    if (sp.text !== undefined) svg.append(text('wv-note-text', x + 7, ya + (yb - ya) / 4, 'start', sp.text));
  }

  // 接線(枠で切る)
  const tangents = (input.tangents ?? []).map((t) => {
    const seg = clipTangent(t.t, t.v, t.slope, { t0: startS, t1: input.durationS, lo, hi });
    const ends = seg?.map((p) => ({ x: px(p.t), y: py(p.v) })) ?? [];
    const [a, b] = ends;
    if (a && b) svg.append(s('line', { class: 'wv-tangent', x1: num(a.x), y1: num(a.y), x2: num(b.x), y2: num(b.y) }));
    return { ...t, points: a && b ? dense(a, b) : [] };
  });
  for (const t of tangents) svg.append(s('circle', { class: 'wv-tangent-dot', cx: px(t.t), cy: py(t.v), r: 3.5 }));

  // 印の点と文字(接線の札は印の札の続きに置いて、重ならないようにする)
  const avoid = [...input.lines.map((l) => Array.from(l.values, (v, k) => ({ x: px(input.times[k] ?? 0), y: py(v) }))), ...tangents.map((t) => t.points)];
  const labeled = tangents.flatMap((t) => (t.text !== undefined ? [{ t: t.t, v: t.v, text: t.text }] : []));
  const placed = placeMarkTexts([...marks, ...labeled], { px, py }, plot, WAVE_W, WAVE_FONT, avoid);
  marks.forEach((m, i) => {
    if (m.t !== undefined && m.v !== undefined) svg.append(s('circle', { class: 'wv-dot', cx: px(m.t), cy: py(m.v), r: 4 }));
    const p = placed[i];
    if (p) svg.append(text('wv-mark-text', p.x, p.y, p.anchor, m.text));
  });
  labeled.forEach((t, i) => {
    const p = placed[marks.length + i];
    if (p) svg.append(text('wv-note-text', p.x, p.y, p.anchor, t.text));
  });
  const boxes = placed.map((p) => p.box);
  for (const a of areas) {
    if (a.text === undefined) continue;
    const p = placeAreaText(a.text, a.top, baseY, plot, boxes, avoid);
    boxes.push(p.box);
    svg.append(text('wv-note-text', p.x, p.y, p.anchor, a.text));
  }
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

/** 図の接線・塗り(probe の名前)を、waveSvg の線の番号と値にする */
function figureShapes(data: WaveData, fig: WaveFigure): Pick<WaveSvgInput, 'tangents' | 'areas'> {
  const lineOf = (probe: string): number => data.lines.findIndex((l) => l.label === probe);
  return {
    tangents: fig.tangents?.map((t) => {
      const slope = waveSlope(data, t.probe, t.t);
      const line = lineOf(t.probe);
      return { line, t: t.t, v: sampleAt(data.times, data.lines[line]!.values, t.t), slope, text: t.text };
    }),
    areas: fig.areas?.map((a) => ({ line: lineOf(a.probe), from: a.from, to: a.to, text: a.text })),
  };
}

export function waveFigureEl(fig: WaveFigure): HTMLElement {
  const data = waveFigureData(getLessonStage(fig.stage), fig);
  const lines = figureLines(data.lines);
  const range = waveYRange(data.lines, fig.marks, fig.yFrom !== undefined && fig.yTo !== undefined ? { lo: fig.yFrom, hi: fig.yTo } : undefined);
  const notes = [
    ...(fig.marks ?? []).map((m) => m.text),
    ...(fig.tangents ?? []).map((t) => (t.text !== undefined ? `接線: ${t.text}` : '接線')),
    ...(fig.areas ?? []).map((a) => (a.text !== undefined ? `面積: ${a.text}` : '面積')),
    ...(fig.spans ?? []).map((sp) => sp.text ?? '跳び'),
  ];
  const label = `時間のグラフ(${data.startS}〜${data.endS} 秒)${notes.map((n) => `、${n}`).join('')}`;
  const svg = waveSvg({ startS: data.startS, durationS: data.endS, times: data.times, lines, range, marks: fig.marks, spans: fig.spans, ...figureShapes(data, fig), label });
  return h(
    'figure',
    { class: 'learn-figure learn-wave' },
    svg,
    lines.length > 1 ? waveLegendEl(lines) : null,
    figCaption(fig.caption),
  );
}
