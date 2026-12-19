import type { BoardState, PartType, PlacedPart } from '../../board/model';
import { terminalPositions } from '../../board/model';
import { wireGridPoints } from '../../board/layout';
import { definedNodes, potentialFraction } from '../../board/potential';
import type { PotentialRange } from '../../board/potential';
import { sampleIndex } from '../../board/wireFlow';
import type { Evaluation } from '../../stages/evaluate';
import type { Netlist, NodeId } from '../../sim/types';
import { CELL } from './geometry';
import { s } from './svg';

export const POTENTIAL_LAYER_CLASS = 'pot-layer';

export interface PotentialLayer {
  /** 測定した盤面(固定部品込み)・評価・ネットリスト・色の範囲を受け取って、盤の svg に層を作る(時刻 0 の電位)。`board` が一部を切り取ったもの(T344)なら、`whole` に切る前の盤を渡す(配線の電位を引くため)。 */
  show(board: BoardState, evaluation: Evaluation, netlist: Netlist, range: PotentialRange, whole?: BoardState): void;
  /** その時刻 t [s] の電位に色を合わせる(`sampleIndex` のステップの電圧)。 */
  setTime(t: number): void;
  /** 盤を描き直して層が外れていたら付け直す。 */
  reattach(): void;
  stop(): void;
  destroy(): void;
}

/** 電位の色(赤 = 高い → 青 = 低い)。不定は灰色。`--pot-*` は base.css。 */
export function potentialColor(fraction: number): string {
  return `color-mix(in oklch, var(--pot-high) ${(fraction * 100).toFixed(1)}%, var(--pot-low))`;
}
export const POTENTIAL_NONE = 'var(--pot-none)';

/** 本体にグラデーションを当てる 2 端子の部品 → 端子の名前(a から b の向き)。smooth = なめらか、false = 真ん中で切り替え。 */
const BODY_ENDS: Partial<Record<PartType, { ends: [string, string]; smooth: boolean }>> = {
  resistor: { ends: ['a', 'b'], smooth: true },
  pot: { ends: ['a', 'b'], smooth: true },
  inductor: { ends: ['a', 'b'], smooth: true },
  ammeter: { ends: ['a', 'b'], smooth: true },
  diode: { ends: ['anode', 'cathode'], smooth: true },
  led: { ends: ['anode', 'cathode'], smooth: true },
  zener: { ends: ['anode', 'cathode'], smooth: true },
  capacitor: { ends: ['a', 'b'], smooth: false },
  varcap: { ends: ['a', 'b'], smooth: false },
  battery: { ends: ['pos', 'neg'], smooth: false },
  acSource: { ends: ['pos', 'neg'], smooth: false },
  switch: { ends: ['a', 'b'], smooth: false },
};

interface Paint {
  el: SVGElement;
  prop: 'stroke' | 'fill';
  node: NodeId | undefined;
}
interface GradientPaint {
  stops: SVGStopElement[]; // 2 つ(なめらか)か 4 つ(切り替え)
  nodes: [NodeId | undefined, NodeId | undefined];
}

let serial = 0;
const key = (x: number, y: number): string => `${x},${y}`;

/**
 * 再生の間、配線・端子・2 端子の部品の本体をその時刻の電位で塗る層(T85)。
 * 配線の層は部品の下(電流の破線の下)、端子と本体の層は盤の一番上に入れる。どちらも操作は下へ通す。
 */
export function createPotentialLayer(svg: SVGSVGElement): PotentialLayer {
  let wiresLayer: SVGGElement | null = null;
  let topLayer: SVGGElement | null = null;
  let paints: Paint[] = [];
  let gradients: GradientPaint[] = [];
  let bodies: { part: PlacedPart; g: SVGGElement; gradientId: string }[] = [];
  let evaluation: Evaluation | null = null;
  let netlist: Netlist | null = null;
  let range: PotentialRange = { lo: 0, hi: 0 };
  let lastIndex = -1;

  const insertWires = (): void => {
    if (!wiresLayer) return;
    const anchor = svg.querySelector('.flow-layer') ?? svg.querySelector('.part');
    if (anchor) svg.insertBefore(wiresLayer, anchor);
    else svg.append(wiresLayer);
  };
  /** 端子と本体の層は、電流の端子の線の層(T158)・LED の光の層(T137)があればその前に入れる */
  const insertTop = (): void => {
    if (!topLayer) return;
    const glow = svg.querySelector('.flow-leads') ?? svg.querySelector('.led-glow-layer');
    if (glow) svg.insertBefore(topLayer, glow);
    else svg.append(topLayer);
  };
  const clear = (): void => {
    wiresLayer?.remove();
    topLayer?.remove();
    wiresLayer = topLayer = null;
    paints = [];
    gradients = [];
    bodies = [];
    evaluation = netlist = null;
    lastIndex = -1;
  };

  const apply = (n: number, t: number): void => {
    if (!evaluation?.sim || !netlist) return;
    const sim = evaluation.sim;
    const defined = definedNodes(netlist, t);
    const colors = defined.map((ok, node) => (ok ? potentialColor(potentialFraction(sim.voltages[node]?.[n] ?? 0, range)) : POTENTIAL_NONE));
    const colorOf = (node: NodeId | undefined): string => (node === undefined ? POTENTIAL_NONE : (colors[node] ?? POTENTIAL_NONE));
    for (const p of paints) p.el.style[p.prop] = colorOf(p.node);
    for (const g of gradients) {
      const [a, b] = [colorOf(g.nodes[0]), colorOf(g.nodes[1])];
      const cols = g.stops.length === 2 ? [a, b] : [a, a, b, b];
      g.stops.forEach((stop, i) => stop.style.setProperty('stop-color', cols[i]));
    }
  };

  /** スイッチは演出中に記号が描き直されるので、そのつど写し直す。 */
  const copyBody = (part: PlacedPart, g: SVGGElement, id: string): void => {
    const orig = svg.querySelector(`g.part[data-part="${CSS.escape(part.id)}"]`);
    g.replaceChildren();
    if (!orig) return;
    for (const child of Array.from(orig.children)) {
      const copy = child.cloneNode(true) as SVGElement;
      for (const el of [copy, ...Array.from(copy.querySelectorAll<SVGElement>('*'))]) {
        el.style.stroke = `url(#${id})`;
        if (el.classList.contains('fill')) el.style.fill = `url(#${id})`;
      }
      g.append(copy);
    }
    const tr = orig.getAttribute('transform');
    if (tr) g.setAttribute('transform', tr);
  };

  return {
    show(board, ev, net, rng, whole) {
      clear();
      if (!ev.sim || !ev.pointNodes) return;
      evaluation = ev;
      netlist = net;
      range = rng;
      const nodes = ev.pointNodes;
      const nodeAtPx = (x: number, y: number): NodeId | undefined => nodes[key(Math.round(x / CELL), Math.round(y / CELL))];
      const circleAt = (src: Element, prop: 'stroke' | 'fill', r?: number): SVGCircleElement => {
        const cx = Number(src.getAttribute('cx'));
        const cy = Number(src.getAttribute('cy'));
        const c = s('circle', { cx, cy, r: r ?? Number(src.getAttribute('r')), class: `pot-dot ${src.getAttribute('class') ?? ''}` });
        paints.push({ el: c, prop, node: nodeAtPx(cx, cy) });
        return c;
      };

      // 配線の層: 線と、つながっている端点の丸(浮いた端点の白抜きは残す)
      const wireEls: SVGElement[] = [];
      const uncut = new Map(whole?.wires.map((w) => [w.id, w]));
      for (const w of board.wires) {
        const full = uncut.get(w.id) ?? w;
        const node = [full.from, full.to, ...wireGridPoints(full)].map((p) => nodes[key(p.x, p.y)]).find((n) => n !== undefined);
        const line = s('line', { x1: w.from.x * CELL, y1: w.from.y * CELL, x2: w.to.x * CELL, y2: w.to.y * CELL, class: 'pot-wire' });
        paints.push({ el: line, prop: 'stroke', node });
        wireEls.push(line);
      }
      for (const src of Array.from(svg.querySelectorAll('.wire-end:not(.floating)'))) wireEls.push(circleAt(src, 'fill'));
      for (const src of Array.from(svg.querySelectorAll('.gnd-rail-line'))) {
        const line = s('line', { class: 'pot-wire' });
        for (const a of ['x1', 'y1', 'x2', 'y2']) line.setAttribute(a, src.getAttribute(a) ?? '0');
        paints.push({ el: line, prop: 'stroke', node: 0 });
        wireEls.unshift(line);
      }
      wiresLayer = s('g', { class: `${POTENTIAL_LAYER_CLASS} pot-wires`, 'aria-hidden': 'true' }, ...wireEls);
      insertWires();

      // 端子・接続点・マーカーの点・2 端子の部品の本体
      const defs = s('defs');
      const topEls: SVGElement[] = [defs];
      bodies = [];
      for (const part of board.parts) {
        const spec = BODY_ENDS[part.type];
        if (!spec) continue;
        const terms = terminalPositions(part);
        const nodeOf = (name: string): NodeId | undefined => {
          const t = terms.find((q) => q.name === name);
          return t ? nodes[key(t.x, t.y)] : undefined;
        };
        const id = `pot-grad-${serial++}`;
        const stops = (spec.smooth ? [0, 1] : [0, 0.5, 0.5, 1]).map((offset) => s('stop', { offset }));
        defs.append(s('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 80, y2: 0 }, ...stops));
        gradients.push({ stops, nodes: [nodeOf(spec.ends[0]), nodeOf(spec.ends[1])] });
        const g = s('g', { class: 'pot-body', 'data-part': part.id }); // 焼けた・熱い印は burnMarks が付ける(T135)
        copyBody(part, g, id);
        bodies.push({ part, g, gradientId: id });
        topEls.push(g);
      }
      for (const src of Array.from(svg.querySelectorAll('.terminal'))) topEls.push(circleAt(src, 'fill'));
      for (const src of Array.from(svg.querySelectorAll('.junction'))) topEls.push(circleAt(src, 'fill'));
      for (const src of Array.from(svg.querySelectorAll('.marker.out .marker-ring'))) {
        const c = circleAt(src, 'fill', 3.5);
        c.setAttribute('class', 'pot-dot pot-marker');
        topEls.push(c);
      }
      topLayer = s('g', { class: `${POTENTIAL_LAYER_CLASS} pot-top`, 'aria-hidden': 'true' }, ...topEls);
      insertTop();
      lastIndex = -1;
      apply(0, 0);
    },
    setTime(t) {
      if (!evaluation?.sim) return;
      const n = sampleIndex(evaluation.sim, t);
      for (const b of bodies) if (b.part.type === 'switch') copyBody(b.part, b.g, b.gradientId);
      if (n === lastIndex && !bodies.some((b) => b.part.type === 'switch')) return;
      lastIndex = n;
      apply(n, t);
    },
    reattach() {
      if (wiresLayer && !wiresLayer.isConnected) insertWires();
      if (topLayer && !topLayer.isConnected) insertTop();
    },
    stop: clear,
    destroy: clear,
  };
}
