import type { GraphGeometry } from './graph';
import { s } from './board/svg';
import { cursorReadout } from './labView';

// 実験室のグラフの水平カーソル(T127)。横の破線 .g-hcursor・右端の取っ手 .g-hcursor-handle・左上の読み .g-hcursor-readout(時刻の札と取っ手を避けて、右上でなく左上)。
// renderGraph が svg を作り直すと外れるので、描き直すたびに show で付け直す。要素は作ったものを使い回す
// (ドラッグ中に層だけを動かすので、押さえている要素を作り直さない)。

export interface GraphHCursor {
  /** values(電圧)の本数だけ出す。geometry は直前に描いたグラフの座標。 */
  show(geometry: GraphGeometry, values: readonly number[]): void;
  hide(): void;
}

export interface GraphHCursorOptions {
  /** i 本目の電圧が v になった(ドラッグ・キー操作。層は自分で動かす)。 */
  onMove(i: number, v: number): void;
}

const HANDLE_W = 22;
const HANDLE_H = 18;
const HIT = 44;
const NAMES = ['A', 'B'];

interface Mark {
  line: SVGLineElement;
  handle: SVGRectElement;
  name: SVGTextElement;
  arrow: SVGTextElement;
  hit: SVGRectElement;
  group: SVGGElement;
}

export function createGraphHCursor(svg: SVGSVGElement, o: GraphHCursorOptions): GraphHCursor {
  let geometry: GraphGeometry | null = null;
  let values: number[] = [];
  const readoutBg = s('rect', { class: 'g-hcursor-readout-bg', height: 16, rx: 3 });
  const readout = s('text', { class: 'g-hcursor-readout', 'dominant-baseline': 'central', 'text-anchor': 'start' });
  const layer = s('g', { class: 'g-hcursor-layer' });
  const marks: Mark[] = [];

  const range = (g: GraphGeometry): { lo: number; hi: number } => g.yRange ?? { lo: g.vAt(g.box.y0), hi: g.vAt(g.box.y1) };

  const moveTo = (i: number, v: number): void => {
    if (!geometry) return;
    const { lo, hi } = range(geometry);
    const clamped = Math.min(hi, Math.max(lo, v));
    values[i] = clamped;
    place();
    o.onMove(i, clamped);
  };

  const make = (i: number): Mark => {
    const line = s('line', { class: `g-hcursor g-hcursor-${i}` });
    const handle = s('rect', {
      class: `g-hcursor-handle g-hcursor-${i}`,
      width: HANDLE_W,
      height: HANDLE_H,
      rx: 4,
      tabindex: 0,
      role: 'slider',
      'aria-label': `水平カーソル ${NAMES[i]}`,
      'aria-orientation': 'vertical',
    });
    const name = s('text', { class: 'g-hcursor-name', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, NAMES[i]);
    const arrow = s('text', { class: 'g-hcursor-arrow', 'text-anchor': 'end', 'dominant-baseline': 'central' });
    const hit = s('rect', { class: 'g-hcursor-hit', width: HIT, height: HIT });
    const group = s('g', { class: 'g-hcursor-mark' }, line, handle, name, arrow, hit);
    const yOf = (e: PointerEvent): number => e.clientY - svg.getBoundingClientRect().top;
    hit.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.stopPropagation(); // グラフをなぞる操作を始めない
      hit.setPointerCapture(e.pointerId);
      handle.focus({ preventScroll: true });
    });
    hit.addEventListener('pointermove', (e) => {
      if (!hit.hasPointerCapture(e.pointerId) || !geometry) return;
      moveTo(i, geometry.vAt(yOf(e)));
    });
    hit.addEventListener('click', (e) => e.stopPropagation());
    handle.addEventListener('keydown', (e) => {
      if (!geometry || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const { lo, hi } = range(geometry);
      moveTo(i, values[i] + ((e.key === 'ArrowUp' ? 1 : -1) * (hi - lo)) / 100);
    });
    return { line, handle, name, arrow, hit, group };
  };

  /** 今の geometry と values に合わせて、要素の位置と読みを置く(要素は作り直さない)。 */
  function place(): void {
    if (!geometry) return;
    const { box } = geometry;
    const { lo, hi } = range(geometry);
    const xh = box.x1 - HANDLE_W - 2;
    marks.forEach((m, i) => {
      const v = values[i];
      m.group.style.display = v === undefined ? 'none' : '';
      if (v === undefined) return;
      const y = geometry!.yAt(v);
      const out = y < box.y1 - 0.5 ? 'up' : y > box.y0 + 0.5 ? 'down' : null;
      const yh = Math.min(box.y0 - HANDLE_H / 2, Math.max(box.y1 + HANDLE_H / 2, y));
      m.line.style.display = out === null ? '' : 'none';
      m.line.setAttribute('x1', String(box.x0));
      m.line.setAttribute('x2', String(box.x1));
      m.line.setAttribute('y1', y.toFixed(1));
      m.line.setAttribute('y2', y.toFixed(1));
      m.handle.setAttribute('x', String(xh));
      m.handle.setAttribute('y', (yh - HANDLE_H / 2).toFixed(1));
      m.handle.setAttribute('aria-valuemin', lo.toFixed(4));
      m.handle.setAttribute('aria-valuemax', hi.toFixed(4));
      m.handle.setAttribute('aria-valuenow', v.toFixed(4));
      m.handle.setAttribute('aria-valuetext', cursorReadout([v]).slice(2));
      m.name.setAttribute('x', String(xh + HANDLE_W / 2));
      m.name.setAttribute('y', yh.toFixed(1));
      m.arrow.textContent = out === 'up' ? '▲' : out === 'down' ? '▼' : '';
      m.arrow.setAttribute('x', String(xh - 3));
      m.arrow.setAttribute('y', yh.toFixed(1));
      m.hit.setAttribute('x', String(xh + HANDLE_W / 2 - HIT / 2));
      m.hit.setAttribute('y', (yh - HIT / 2).toFixed(1));
    });
    const text = cursorReadout(values);
    readout.textContent = text;
    readoutBg.style.display = readout.style.display = text === '' ? 'none' : '';
    const w = text.length * 6.2 + 10;
    readoutBg.setAttribute('x', String(box.x0 + 3));
    readoutBg.setAttribute('y', String(box.y1 + 19));
    readoutBg.setAttribute('width', w.toFixed(1));
    readout.setAttribute('x', String(box.x0 + 8));
    readout.setAttribute('y', String(box.y1 + 27));
  }

  return {
    show(g, vs) {
      geometry = g;
      values = [...vs];
      if ((g.kind ?? 'wave') !== 'wave' || vs.length === 0) {
        layer.remove();
        return;
      }
      while (marks.length < Math.min(2, vs.length)) {
        const m = make(marks.length);
        marks.push(m);
        layer.append(m.group);
      }
      if (!readout.isConnected) layer.append(readoutBg, readout);
      if (!layer.isConnected) svg.append(layer);
      place();
    },
    hide() {
      layer.remove();
    },
  };
}
