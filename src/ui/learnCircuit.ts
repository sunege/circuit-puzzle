// 単元の回路の図(T147): 操作できない図に、数値の札・電流の札・電位の色・電流の流れ・部品の強調・吹き出しを重ねる。
import { terminalPositions } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import type { BoardState, Marker } from '../board/model';
import type { SegmentFlow } from '../board/wireFlow';
import { potentialRange } from '../board/potential';
import { cropSegment, figureCrop, figureDrawBoard, figureEvaluation, figureNeedsEvaluation, figureReadings, figureSwitchAt } from '../learn/figure';
import type { FigureCrop } from '../learn/figure';
import { figureStage } from '../learn/figureStage';
import type { CircuitFigure } from '../learn/types';
import { withoutBlackBox } from '../stages/blackBox';
import type { Evaluation } from '../stages/evaluate';
import { netlistContextOf, stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { labelPaths } from './board/currentLabels';
import { createChargeLayer } from './board/chargeLayer';
import { createFlowLayer } from './board/flowLayer';
import { flowSource } from './board/flowModel';
import type { FlowSource } from './board/flowModel';
import { CELL, contentBounds } from './board/geometry';
import type { Rect as BoxRect } from './board/geometry';
import { boardRect } from './board/labels';
import { createPotentialLayer } from './board/potentialLayer';
import type { SwitchAt } from './board/render';
import { scalePins } from './board/terminalMarks';
import { s } from './board/svg';
import { h } from './dom';
import { figCaption } from './learnInline';
import { formatCurrent } from './format';
import { NOTE_MARGIN_X, NOTE_MARGIN_Y, anchorPin, arrowWidth, bodyRect, compactVisible, markerScale, figureViewBox, grow, markRects, placeNotes, preferLayout, toEdges } from './learnCircuitPlace';
import type { FigureNote, PlacedNote } from './learnCircuitPlace';
import { FONT_MAX, PHONE_BOX, figureFont, minShrinkFont, settleFont } from './learnFigFont';
import type { FigBox } from './learnFigFont';
import type { Rect } from './board/labels';
import type { Obstacles } from './learnLabelFit';
import { dodgeMarkers, dodgeRailText, dodgeWires, separateLabels, dropCoveredLocks, labelRects, resetLabels, spreadLabelLines } from './learnLabelFit';
import { staticBoardSvg } from './staticBoard';

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 図の中の文字を、画面でこの大きさ(CSS px)より大きくは見せない。 */
const MAX_SHOWN_PX = 20;

/** つながる前に捨てられた図の見張りを、これだけのフレームであきらめる。 */
const WATCH_LIMIT_FRAMES = 600;

/** 流れの破線を、svg が DOM につながっている間だけ動かす。外れたら(カードを進めたら)層を捨てて見張りもやめる。 */
function runFlow(svg: SVGSVGElement, source: FlowSource, t: number): void {
  const layer = createFlowLayer(svg);
  const start = (): void => {
    layer.show(source);
    layer.setTime(t);
  };
  if (reducedMotion()) {
    start(); // 止まった矢印だけ(動かないので見張らない)
    return;
  }
  let seen = false;
  let frames = 0;
  const watch = (): void => {
    if (svg.isConnected) {
      if (!seen) {
        seen = true;
        start();
      }
    } else if (seen || ++frames > WATCH_LIMIT_FRAMES) {
      layer.destroy();
      return;
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
}

/** 部品の後ろに、太い半透明の縁取り(部品の記号を写したもの)。 */
function highlight(svg: SVGSVGElement, ids: readonly string[]): void {
  for (const id of ids) {
    const orig = svg.querySelector(`g.part[data-part="${CSS.escape(id)}"]`);
    if (!orig) continue;
    const copy = orig.cloneNode(true) as SVGGElement;
    copy.setAttribute('class', 'fig-hl');
    copy.removeAttribute('data-part');
    copy.setAttribute('aria-hidden', 'true');
    orig.before(copy);
  }
}

function noteEl(n: PlacedNote, font: number): SVGGElement {
  const { x0, y0, x1, y1 } = n.rect;
  const cy = (y0 + y1) / 2;
  if (n.kind === 'current') {
    // 遊ぶ画面の一時停止の電流の札(T86)と同じ見た目: 向きの矢印と値(枠なし)
    const aw = arrowWidth(font);
    const k = font / 13;
    return s(
      'g',
      { class: 'cur-label' },
      n.leader ? s('line', { class: 'cur-leader', ...n.leader }) : null,
      s('polygon', { class: 'cur-arrow', points: '-5,-5 6,0 -5,5', transform: `translate(${x0 + aw / 2} ${cy}) rotate(${n.angle}) scale(${k.toFixed(3)})` }),
      s('text', { class: 'cur-text', x: x0 + aw, y: cy, 'font-size': font, 'dominant-baseline': 'central' }, n.text),
    );
  }
  return s(
    'g',
    { class: n.kind === 'callout' ? `fig-callout${n.tag ? ' fig-tag' : ''}` : 'fig-reading' },
    n.leader ? s('line', { class: 'fig-leader', ...n.leader }) : null,
    n.kind === 'callout' && !n.tag ? s('circle', { class: 'fig-pin', cx: n.pin.x, cy: n.pin.y, r: 3.5 }) : null,
    s('rect', { class: 'fig-box', x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: n.tag ? 4 : n.kind === 'callout' ? 8 : 5 }),
    s('text', { class: 'fig-text', x: (x0 + x1) / 2, y: cy, 'font-size': font }, n.text),
  );
}

const segLength = (f: SegmentFlow): number => Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);
const CURRENT_TRIES = 3; // 道の中で、長い区間から数えて何本まで置き場を探すか(currentLabels.ts と同じ)

/** 電流の札(遊ぶ画面の T86 と同じ道ごとの値。最後の時刻)。置き場所は札・吹き出しと同じ探し方。 */
function currentNotes(source: FlowSource, board: BoardState, markers: Marker[], t: number, crop: FigureCrop | null): FigureNote[] {
  return labelPaths(source.wiresAt(t), board, markers, source.iMax).flatMap((path) => {
    const segments = crop ? path.segments.flatMap((seg) => cropSegment(crop, seg) ?? []) : path.segments;
    if (segments.length === 0) return [];
    const spots = [...segments]
      .sort((x, y) => segLength(y) - segLength(x))
      .slice(0, CURRENT_TRIES)
      .map((seg) => ({
        pin: { x: ((seg.from.x + seg.to.x) / 2) * CELL, y: ((seg.from.y + seg.to.y) / 2) * CELL },
        angle: (Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x) * 180) / Math.PI + (path.amps < 0 ? 180 : 0),
      }));
    return [{ kind: 'current', text: formatCurrent(path.amps), pin: spots[0]?.pin ?? { x: 0, y: 0 }, spots }];
  });
}

/** 電流の流れを、切り取った範囲だけにする(区間の並びはどの時刻でも同じ。同じ配列には同じ配列を返す)。 */
function cropFlow(source: FlowSource, crop: FigureCrop): FlowSource {
  const cache = new WeakMap<readonly SegmentFlow[], SegmentFlow[]>();
  const cut = (frame: readonly SegmentFlow[]): SegmentFlow[] => {
    let out = cache.get(frame);
    if (!out) cache.set(frame, (out = frame.flatMap((seg) => cropSegment(crop, seg) ?? [])));
    return out;
  };
  return { segments: cut(source.segments), iMax: source.iMax, at: (t) => cut(source.at(t)), wiresAt: (t) => cut(source.wiresAt(t)) };
}

function notesOf(stage: StageDef, fig: CircuitFigure, board: BoardState, markers: Marker[], ev: Evaluation | null): FigureNote[] {
  const notes: FigureNote[] = [];
  for (const c of fig.callouts ?? []) {
    const pin = anchorPin(board, markers, c);
    if (!pin) throw new Error(`ステージ ${stage.id} の図の吹き出し「${c.text}」の付け先がありません`);
    notes.push({ kind: 'callout', text: c.text, pin });
  }
  if (fig.readings && ev) {
    for (const r of figureReadings(stage, board, ev, fig.atS)) {
      if (fig.hideReading?.includes(r.label)) continue;
      const pin = anchorPin(board, markers, r.anchor);
      if (!pin && fig.focus) continue; // 拡大の範囲の外
      if (!pin) throw new Error(`ステージ ${stage.id} の図の札「${r.label}」の付け先がありません`);
      notes.push({ kind: 'reading', text: `${r.label} ${r.text}`, pin });
    }
  }
  return notes;
}

/** 単元の図の回路の範囲の余白と最小の大きさ(マス)。遊ぶ画面より小さくして、図(と文字)を大きく見せる。 */
const FIG_PAD_CELLS = 0.6;
const FIG_MIN_CELLS = 4;

function fitView(svg: SVGSVGElement, view: BoxRect): void {
  svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
  svg.style.aspectRatio = `${view.w} / ${view.h}`;
  svg.style.setProperty('--fig-ratio', (view.w / view.h).toFixed(4)); // 高さの上限から幅を決める(learnFigure.css)
}

/** PC 幅で横長の図が広がって文字が大きくなりすぎないよう、文字が MAX_SHOWN_PX を超える幅にはしない。 */
function capWidth(svg: SVGSVGElement, view: BoxRect, font: number): void {
  svg.style.maxWidth = `${Math.round((view.w * MAX_SHOWN_PX) / font)}px`;
}

/** 値の文字が避ける配線と部品の記号(ワールド座標)。 */
function obstaclesOf(board: BoardState): Obstacles {
  const bodies = board.parts.map((p) => {
    const b = bodyRect(p);
    const r = { x0: b.x0 + 3, y0: b.y0 + 3, x1: b.x1 - 3, y1: b.y1 - 3 }; // 値の文字は記号の縁すれすれまで寄ってよい
    const ts = terminalPositions(p);
    return { rect: r, x: (ts.reduce((a, q) => a + q.x, 0) / ts.length) * CELL, y: (ts.reduce((a, q) => a + q.y, 0) / ts.length) * CELL };
  });
  return { wires: board.wires.map((w) => ({ x0: w.from.x * CELL, y0: w.from.y * CELL, x1: w.to.x * CELL, y1: w.to.y * CELL })), bodies };
}

/** 「新」の印(新品に交換した部品。render.ts)の文字の大きさ。図では印の点を中心に、文字が font の大きさになるよう拡大する。 */
const BADGE_TEXT_PX = 10;

/** 拡大した「新」の印の長方形(札・吹き出しが避ける)。 */
function badgeRects(svg: SVGSVGElement, font: number): Rect[] {
  const r = (8 * font) / BADGE_TEXT_PX + 2;
  return Array.from(svg.querySelectorAll<SVGGElement>('g.repaired-badge')).flatMap((g) => {
    const m = /translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/.exec(g.dataset.at ?? '');
    return m ? [{ x0: Number(m[1]) - r, y0: Number(m[2]) - r, x1: Number(m[1]) + r, y1: Number(m[2]) + r }] : [];
  });
}

/**
 * 図の中の文字の大きさ: 値の文字は CSS の --fig-font、印(OUT など)はタグごと拡大する。
 * 値の文字は最初の置き場所に戻してから直すので、大きさを変えて何度呼んでもよい。minFont は値の文字を縮めてよい下限。
 */
function applyFont(svg: SVGSVGElement, font: number, board: BoardState, minFont = 0): void {
  svg.style.setProperty('--fig-font', `${font}px`);
  resetLabels(svg);
  spreadLabelLines(svg, font);
  const k = markerScale(font);
  dodgeMarkers(svg, font, k);
  const obs = obstaclesOf(board);
  dodgeWires(svg, font, obs, minFont);
  separateLabels(svg, font, obs);
  dodgeRailText(svg, font);
  dropCoveredLocks(svg, font);
  // 箱の端子の番号は図では小さすぎるので、端子の点を中心に印と同じ倍率で拡大する(遊ぶ盤は変えない)
  for (const g of Array.from(svg.querySelectorAll('g.blackbox-term'))) {
    const c = g.querySelector('circle');
    const x = Number(c?.getAttribute('cx'));
    const y = Number(c?.getAttribute('cy'));
    g.setAttribute('transform', `translate(${x} ${y}) scale(${Math.max(1, k * 0.8).toFixed(3)}) translate(${-x} ${-y})`);
  }
  scalePins(svg, font); // ラッチの端子の名前(T384)
  for (const g of Array.from(svg.querySelectorAll('g.marker.out'))) {
    const ring = g.querySelector('.marker-ring');
    const x = Number(ring?.getAttribute('cx'));
    const y = Number(ring?.getAttribute('cy'));
    g.setAttribute('transform', `translate(${x} ${y}) scale(${k.toFixed(3)}) translate(${-x} ${-y})`);
  }
  for (const g of Array.from(svg.querySelectorAll<SVGGElement>('g.repaired-badge'))) {
    if (!g.dataset.at) g.dataset.at = g.getAttribute('transform') ?? '';
    g.setAttribute('transform', `${g.dataset.at} scale(${(font / BADGE_TEXT_PX).toFixed(3)})`);
  }
}

/**
 * 単元の図の盤の SVG(`staticBoardSvg` を、小さめの余白の回路の範囲に合わせ、文字を大きくしたもの)。
 * `content` は回路の範囲、`font` は図の中の文字の大きさ。「動かす」カードも使う。`crop` があれば、その範囲だけを描く(T344)。
 */
export function lessonBoardSvg(stage: StageDef, whole: BoardState, label = '回路の図', box: FigBox = PHONE_BOX, crop: FigureCrop | null = null, switchAt?: SwitchAt): { svg: SVGSVGElement; content: BoxRect; font: number } {
  const svg = staticBoardSvg(stage, whole, label, crop, switchAt);
  svg.classList.add('fig-svg');
  const board = crop?.board ?? whole;
  const markers = crop?.markers ?? stageMarkers(stage, board);
  const content = contentBounds(board, markers, stage.board.cols, stage.board.rows, FIG_PAD_CELLS, FIG_MIN_CELLS);
  // 文字を大きくすると範囲が広がるので、広がった範囲でも足りる大きさまで大きくし直す(T180)
  let view: BoxRect = content;
  const viewOf = (font: number): BoxRect => {
    applyFont(svg, font, board, minShrinkFont(view, box));
    view = figureViewBox(content, [...labelRects(svg, font), ...markRects(markers, font)], 2);
    return view;
  };
  const font = settleFont(viewOf, figureFont(content, box), box);
  const shown = viewOf(font);
  fitView(svg, shown);
  capWidth(svg, shown, font);
  return { svg, content, font };
}

/** 図の中のコンデンサの電荷の ± の大きさ(盤の再生中に対する倍率) */
const FIG_CHARGE_SCALE = 1.1;

/** 単元の回路の図(`figure.learn-figure`)。数値を重ねる図で盤が不正なら Error。 */
export function circuitFigureEl(fig: CircuitFigure): HTMLElement {
  const stage = figureStage(fig);
  const whole = figureDrawBoard(stage, fig); // 計算・電流の道は回路全体、描くのは board(`focus` で切り取ったもの)
  const crop = figureCrop(stage, fig, whole);
  const board = crop?.board ?? whole;
  const allMarkers = stageMarkers(stage, whole);
  const markers = crop?.markers ?? allMarkers;
  const { cols, rows } = stage.board;
  const base = lessonBoardSvg(stage, whole, undefined, undefined, crop, figureSwitchAt(stage, fig));
  const { svg, content } = base;
  // タグを外に出す印(tagOut): 点だけ残し、タグは引き出し線つきの札(吹き出し)に出す。置き場所の計算では、タグのない印として扱う
  const tagOut = new Set(fig.tagOut ?? []);
  for (const g of Array.from(svg.querySelectorAll('g.marker.out'))) {
    if (!tagOut.has(g.getAttribute('data-marker') ?? '')) continue;
    for (const el of Array.from(g.children)) if (!el.classList.contains('marker-ring')) el.remove();
  }
  const placeMarkers = markers.map((m) => (tagOut.has(m.label) ? { ...m, label: '' } : m));
  const visible = grow(toEdges(content), NOTE_MARGIN_X, NOTE_MARGIN_Y);

  let ev: Evaluation | null = null;
  if (figureNeedsEvaluation(fig)) {
    ev = figureEvaluation(stage, fig);
    if (ev.issues.length > 0 || !ev.sim) throw new Error(`単元のステージ ${stage.id} の図のボードが不正です: ${ev.issues.join(' / ')}`);
  }
  const sim = ev?.sim ?? null;
  const tEnd = sim ? (sim.times[sim.times.length - 1] ?? 0) : 0;
  const t = fig.atS ?? tEnd;

  const { netlist } = boardToNetlist(whole, netlistContextOf(stage, whole));
  if (fig.potential && ev && sim) {
    const layer = createPotentialLayer(svg);
    layer.show(withoutBlackBox(board), ev, netlist, potentialRange(sim, netlist), whole);
    layer.setTime(t);
  }
  if (sim) {
    const charge = createChargeLayer(svg, FIG_CHARGE_SCALE);
    charge.show(withoutBlackBox(board), sim, netlist);
    charge.setTime(t);
  }
  const source = ev && (fig.flow || fig.currents) ? flowSource(stage, whole, ev) : null;
  if (fig.flow && source) runFlow(svg, crop ? cropFlow(source, crop) : source, t);
  highlight(svg, fig.highlight ?? []);

  // 札・吹き出しで表示の範囲が広がって図が縮むなら、文字を大きくして置き直す(settleFont)
  const notes = [...notesOf(stage, fig, board, markers, ev), ...[...tagOut].map((label): FigureNote => ({ kind: 'callout', text: label, pin: anchorPin(board, markers, { marker: label }) ?? { x: 0, y: 0 }, tag: true })), ...(fig.currents && source ? currentNotes(source, whole, allMarkers, t, crop) : [])];
  // 値の文字は図で動かす(applyFont)ので、動かしたあとの箱(labelRects)も避ける
  let applied = base.font;
  let last: BoxRect = content;
  const layout = (font: number, vis: Rect, wideX?: number): { placed: PlacedNote[]; rest: FigureNote[]; view: BoxRect } => {
    if (font !== applied) {
      applyFont(svg, font, board, minShrinkFont(last));
      applied = font;
    }
    const r = placeNotes(board, placeMarkers, notes, vis, boardRect(cols, rows), font, [...labelRects(svg, font), ...badgeRects(svg, font)], wideX);
    last = figureViewBox(content, [...r.placed.map((n) => n.rect), ...markRects(placeMarkers, font), ...labelRects(svg, font)]);
    return { ...r, view: last };
  };
  const settle = (vis: Rect, wideX?: number): { font: number; rest: FigureNote[] } => {
    const font = settleFont((f) => layout(f, vis, wideX).view, base.font);
    return { font, rest: layout(font, vis, wideX).rest };
  };
  let pick = { ...settle(visible), vis: visible, wideX: undefined as number | undefined };
  // 札を横に置いたせいで図が縮み、文字を FONT_MAX より大きくしないと読めない(か、置けない札がある)なら、縦に空いた所へ詰めて置き直す(T180)
  if (notes.length > 0 && (pick.font > FONT_MAX || pick.rest.length > 0)) {
    const vis = compactVisible(content);
    const alt = { ...settle(vis, 0), vis, wideX: 0 };
    if (preferLayout(pick, alt)) pick = alt;
  }
  const font = pick.font;
  const { placed, rest, view } = layout(font, pick.vis, pick.wideX);
  if (placed.length > 0) svg.append(s('g', { class: 'fig-notes', 'aria-hidden': 'true' }, ...placed.map((n) => noteEl(n, font))));
  const texts = [...placed, ...rest].map((n) => (n.kind === 'current' ? `電流 ${n.text}` : n.text));
  if (texts.length > 0) svg.setAttribute('aria-label', `回路の図。${texts.join('、')}`);
  fitView(svg, view);
  capWidth(svg, view, font);

  return h(
    'figure',
    { class: 'learn-figure learn-circuit' },
    svg,
    rest.length > 0 ? h('div', { class: 'fig-rest', 'aria-hidden': 'true' }, ...rest.map((n) => h('p', { class: `fig-rest-${n.kind === 'callout' ? 'callout' : 'reading'}` }, n.kind === 'current' ? `電流 ${n.text}` : n.text))) : null,
    fig.potential
      ? h('div', { class: 'fig-legend' }, h('span', { class: 'fig-legend-bar', 'aria-hidden': 'true' }), '赤 = 高い・青 = 低い')
      : null,
    figCaption(fig.caption),
  );
}
