// お絵かきペンの方眼(T298): 11×11 の点・絵の線・点の丸を svg に描く。タップは格子点にして onTap に渡す。
import { PEN_GRID } from '../../board/pen';
import { gridToScreen, PEN_SIZE, screenToGrid } from '../penGridModel';

const NS = 'http://www.w3.org/2000/svg';

function el(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

const pointsAttr = (pts: readonly (readonly [number, number])[]): string => pts.map(([x, y]) => gridToScreen(x, y).join(',')).join(' ');

export interface PenGrid {
  svg: SVGSVGElement;
  /** 絵を描き直す */
  draw(points: readonly [number, number][]): void;
}

export function createPenGrid(onTap: (p: [number, number]) => void): PenGrid {
  const svg = el('svg', { class: 'pen-grid', viewBox: `0 0 ${PEN_SIZE} ${PEN_SIZE}`, role: 'img', 'aria-label': '絵を描く方眼。点をタップして線を引く' }) as SVGSVGElement;
  const dynamic = el('g', {});
  const [zx, zy] = gridToScreen(0, 0);
  const [lo, hi] = [gridToScreen(-PEN_GRID, PEN_GRID), gridToScreen(PEN_GRID, -PEN_GRID)];
  svg.append(
    el('line', { class: 'pen-axis', x1: lo[0], y1: zy, x2: hi[0], y2: zy }),
    el('line', { class: 'pen-axis', x1: zx, y1: lo[1], x2: zx, y2: hi[1] }),
  );
  for (let x = -PEN_GRID; x <= PEN_GRID; x++) {
    for (let y = -PEN_GRID; y <= PEN_GRID; y++) {
      const [cx, cy] = gridToScreen(x, y);
      svg.append(el('circle', { class: 'pen-dot', cx, cy, r: 2 }));
    }
  }
  svg.append(dynamic, el('text', { class: 'pen-scale', x: 6, y: PEN_SIZE - 4 }, '1 マス = 1 V'));
  svg.addEventListener('click', (ev) => {
    const r = svg.getBoundingClientRect();
    if (r.width === 0) return;
    const k = PEN_SIZE / r.width;
    onTap(screenToGrid((ev.clientX - r.left) * k, (ev.clientY - r.top) * k));
  });
  const draw = (points: readonly [number, number][]): void => {
    dynamic.replaceChildren();
    const n = points.length;
    if (n >= 2) dynamic.append(el('polyline', { class: 'pen-line', points: pointsAttr(points) }));
    if (n >= 3) {
      const [a, b] = [gridToScreen(points[n - 1][0], points[n - 1][1]), gridToScreen(points[0][0], points[0][1])];
      dynamic.append(el('line', { class: 'pen-close', x1: a[0], y1: a[1], x2: b[0], y2: b[1] }));
    }
    points.forEach(([x, y], k) => {
      const [cx, cy] = gridToScreen(x, y);
      if (k === n - 1) dynamic.append(el('circle', { class: 'pen-last', cx, cy, r: 6 }));
      else if (k === 0) dynamic.append(el('circle', { class: 'pen-first', cx, cy, r: 6 }));
      else dynamic.append(el('circle', { class: 'pen-pt', cx, cy, r: 3.5 }));
    });
  };
  return { svg, draw };
}
