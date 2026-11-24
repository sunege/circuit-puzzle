import { floatingEnds, junctionPoints } from '../../board/layout';
import { terminalPositions } from '../../board/model';
import type { BoardState, Marker, PlacedPart } from '../../board/model';
import { CELL, rotatePx } from './geometry';
import { junctionDot } from './junction';
import { layoutAnnotations } from './labels';
import type { Annotation } from './labels';
import { SYMBOL_LETTER, lockShape, symbolShapes } from './symbols';
import { s } from './svg';

/** 盤面の大きさ(格子点の数)。 */
export interface BoardView {
  cols: number;
  rows: number;
}

const px = (n: number): number => n * CELL;

function renderPart(part: PlacedPart, ann: Annotation | undefined): SVGElement[] {
  const out: SVGElement[] = [];
  const ox = px(part.x);
  const oy = px(part.y);
  const classes = part.fixed ? 'part fixed' : 'part';

  out.push(
    s(
      'g',
      { class: classes, transform: `translate(${ox} ${oy}) rotate(${part.rot})`, 'data-part': part.id },
      ...symbolShapes(part.type),
    ),
  );

  // 記号の中央(局所座標 (40, 0))。文字は回さずにワールド座標で置く
  const [mx, my] = rotatePx(40, 0, part.rot);
  const mid = { x: ox + mx, y: oy + my };

  const letter = SYMBOL_LETTER[part.type];
  if (letter) {
    out.push(s('text', { x: mid.x, y: mid.y, class: 'label letter', 'text-anchor': 'middle' }, letter));
  }

  if (ann?.label) {
    const { x, y, anchor, text } = ann.label;
    out.push(s('text', { x, y, 'text-anchor': anchor, class: part.fixed ? 'label fixed' : 'label' }, text));
  }

  if (ann?.lock) {
    const lock = lockShape();
    lock.setAttribute('transform', `translate(${ann.lock.x} ${ann.lock.y})`);
    out.push(lock);
  }

  // 端子
  for (const t of terminalPositions(part)) {
    out.push(s('circle', { cx: px(t.x), cy: px(t.y), r: 4.5, class: part.fixed ? 'terminal fixed' : 'terminal' }));
  }
  return out;
}

function renderMarker(m: Marker): SVGElement[] {
  const x = px(m.x);
  const y = px(m.y);
  if (m.label === 'GND') {
    return [
      s(
        'g',
        { class: 'marker gnd', 'data-marker': m.label },
        s('line', { x1: x, y1: y, x2: x, y2: y + 10 }),
        s('line', { x1: x - 11, y1: y + 10, x2: x + 11, y2: y + 10 }),
        s('line', { x1: x - 7, y1: y + 15, x2: x + 7, y2: y + 15 }),
        s('line', { x1: x - 3, y1: y + 20, x2: x + 3, y2: y + 20 }),
      ),
    ];
  }
  // OUT / OUT1 / OUT2 など: ラベル付きの端子
  const w = 8 + m.label.length * 8;
  return [
    s(
      'g',
      { class: 'marker out', 'data-marker': m.label },
      s('circle', { cx: x, cy: y, r: 6.5, class: 'marker-ring' }),
      s('rect', { x: x + 10, y: y - 21, width: w, height: 17, rx: 4, class: 'marker-tag' }),
      s('text', { x: x + 10 + w / 2, y: y - 12.5, class: 'marker-text', 'text-anchor': 'middle' }, m.label),
    ),
  ];
}

/** 盤面を svg に描き直す。svg の中身は毎回作り直す(viewBox は触らない)。 */
export function renderBoard(svg: SVGSVGElement, board: BoardState, markers: Marker[], view: BoardView): void {
  // 盤の範囲(格子点の外側に 0.6 マス)。内側を少し明るく塗り、外周に薄い枠を描く
  const margin = CELL * 0.6;
  const frame = s('rect', {
    x: -margin,
    y: -margin,
    width: (view.cols - 1) * CELL + margin * 2,
    height: (view.rows - 1) * CELL + margin * 2,
    rx: 10,
    class: 'board-frame',
  });
  const grid: SVGElement[] = [frame];
  for (let gy = 0; gy < view.rows; gy++) {
    for (let gx = 0; gx < view.cols; gx++) {
      grid.push(s('circle', { cx: px(gx), cy: px(gy), r: 1.8, class: 'grid-dot' }));
    }
  }

  // 配線の端点は小さな丸。どこにもつながっていない端点は白抜きにして、浮いていると分かるようにする
  const floating = new Set(floatingEnds(board, markers).map((p) => `${p.x},${p.y}`));
  const endDot = (p: { x: number; y: number }): SVGElement =>
    floating.has(`${p.x},${p.y}`)
      ? s('circle', { cx: px(p.x), cy: px(p.y), r: 4, class: 'wire-end floating' })
      : s('circle', { cx: px(p.x), cy: px(p.y), r: 3.5, class: 'wire-end' });
  const wires: SVGElement[] = [];
  for (const w of board.wires) {
    wires.push(
      s('line', { x1: px(w.from.x), y1: px(w.from.y), x2: px(w.to.x), y2: px(w.to.y), class: 'wire', 'data-wire': w.id }),
      endDot(w.from),
      endDot(w.to),
    );
  }

  const notes = layoutAnnotations(board, markers);
  const parts = board.parts.flatMap((p) => renderPart(p, notes.get(p.id)));
  const dots = junctionPoints(board, markers).map(junctionDot);
  const marks = markers.flatMap(renderMarker);
  svg.replaceChildren(s('g', { class: 'grid' }, ...grid), ...wires, ...parts, ...dots, ...marks);
}
