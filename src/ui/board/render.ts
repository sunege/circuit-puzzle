import { floatingEnds, junctionPoints, openTerminals } from '../../board/layout';
import { terminalPositions } from '../../board/model';
import type { BoardState, Marker, PlacedPart } from '../../board/model';
import type { SwitchState } from '../../board/switchState';
import { movableFixedPartIds, movableMarkerLabels } from '../../stages/fixtures';
import { withoutBlackBox } from '../../stages/blackBox';
import type { BlackBoxDef } from '../../stages/blackBox';
import { outsideBox, renderBlackBox, renderBoxTerminals, withBoxContents } from './blackBoxMark';
import { namedPointLabels } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { CELL, rotatePx } from './geometry';
import { renderCrossings } from './crossings';
import { junctionDot } from './junction';
import { renderSlots } from './slotMarks';
import { labAmmeterNames } from '../../stages/labCurrent';
import { LINE_H, MARKER_ICON_W, boardRect, layoutAnnotations, markerTagRect, railSymbolAt } from './labels';
import type { Annotation } from './labels';
import { SYMBOL_LETTER, lockShape, symbolShapes } from './symbols';
import { terminalMarkTexts } from './terminalMarks';
import { s } from './svg';

/** 盤面の大きさ(格子点の数)。 */
export interface BoardView {
  cols: number;
  rows: number;
}

const px = (n: number): number => n * CELL;

/** 部品ごとのスイッチの状態(T71)。スイッチ類以外は undefined を返す。 */
export type SwitchAt = (part: PlacedPart) => SwitchState | undefined;

/** locked: 鍵の印を描くか(動かせる固定部品は描かない。置き場所は layoutAnnotations が取ったまま。T88)。 */
/** repaired: 新品に交換した固定部品(T104)。鍵の代わりに小さな「新」の印を描く。 */
function renderPart(part: PlacedPart, ann: Annotation | undefined, locked: boolean, switchAt?: SwitchAt, repaired = false): SVGElement[] {
  const out: SVGElement[] = [];
  const ox = px(part.x);
  const oy = px(part.y);
  const classes = part.fixed ? 'part fixed' : 'part';

  out.push(
    s(
      'g',
      { class: classes, transform: `translate(${ox} ${oy}) rotate(${part.rot})`, 'data-part': part.id },
      ...symbolShapes(part.type, part.params, part.rot, switchAt?.(part)),
    ),
  );

  // 記号の中央(局所座標 (40, 0))。文字は回さずにワールド座標で置く
  const [mx, my] = rotatePx(40, 0, part.rot);
  const mid = { x: ox + mx, y: oy + my };

  const letter = SYMBOL_LETTER[part.type];
  if (letter) {
    out.push(s('text', { x: mid.x, y: mid.y, class: 'label letter', 'text-anchor': 'middle' }, letter));
  }

  out.push(...terminalMarkTexts(part.type, ox, oy, part.rot));

  if (ann?.label) {
    const { x, y, anchor, text } = ann.label;
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const ly = y + (i - (lines.length - 1) / 2) * LINE_H;
      out.push(s('text', { x, y: ly, 'text-anchor': anchor, class: part.fixed ? 'label fixed' : 'label' }, line));
    });
  }

  if (repaired) {
    const at = ann?.lock ?? { x: mid.x + 16, y: mid.y - 16 };
    out.push(s('g', { class: 'repaired-badge', transform: `translate(${at.x} ${at.y})` }, s('circle', { r: 8 }), s('text', { y: 3.5, 'text-anchor': 'middle' }, '新')));
  } else if (ann?.lock && locked) {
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

/** OUT のタグの印: 動かせるなら「つまめる」印(⠿)、動かせないなら鍵、分からない(想定解を見る)ならなし(T88)。 */
type MarkerIcon = 'grip' | 'lock' | null;

function renderMarker(m: Marker, markers: readonly Marker[], icon: MarkerIcon, named = false): SVGElement[] {
  if (m.rail) return []; // レールは renderRail がまとめて描く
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
  // OUT / OUT1 / OUT2 など: ラベル付きの端子。タグは右上(盤の外にはみ出すなら左上)
  const tag = markerTagRect(m, markers);
  const w = tag.x1 - tag.x0;
  // 印はタグの、点から遠い側の端に置く(点を押す配線の操作と離す)。印がなければ文字を全体の中央に
  const right = tag.x0 > x;
  const iconX = right ? tag.x1 - 3 - MARKER_ICON_W / 2 : tag.x0 + 3 + MARKER_ICON_W / 2;
  const textX = icon ? (right ? tag.x0 + (w - MARKER_ICON_W) / 2 : tag.x0 + MARKER_ICON_W + (w - MARKER_ICON_W) / 2) : tag.x0 + w / 2;
  const iconEl: SVGElement[] = [];
  if (icon === 'grip') iconEl.push(s('text', { x: iconX, y: y - 12.5, class: 'marker-grip', 'text-anchor': 'middle' }, '⠿'));
  if (icon === 'lock') {
    const lock = lockShape();
    lock.setAttribute('transform', `translate(${iconX} ${y - 12.25})`);
    lock.classList.add('marker-lock');
    iconEl.push(lock);
  }
  return [
    s(
      'g',
      { class: `marker out${named ? ' named' : ''}${icon === 'grip' ? ' movable' : ''}`, 'data-marker': m.label },
      s('circle', { cx: x, cy: y, r: 6.5, class: 'marker-ring' }),
      s('rect', { x: tag.x0, y: tag.y0, width: w, height: 17, rx: 4, class: 'marker-tag' }),
      s('text', { x: textX, y: y - 12.5, class: 'marker-text', 'text-anchor': 'middle' }, m.label),
      ...iconEl,
    ),
  ];
}

/**
 * GND レール: 行の左端から右端までの太い線と、左端の外側の接地記号・「GND」の文字(1 つだけ)。
 * レールの各点には記号を描かない。
 */
function renderRail(markers: readonly Marker[]): SVGElement[] {
  const rail = markers.filter((m) => m.rail);
  const sym = railSymbolAt(rail);
  if (!sym) return [];
  const right = px(Math.max(...rail.map((m) => m.x)));
  const { x, y } = sym;
  return [
    s(
      'g',
      { class: 'gnd-rail', 'data-marker': 'GND' },
      s('line', { x1: x, y1: y, x2: right, y2: y, class: 'gnd-rail-line' }),
      s('line', { x1: x, y1: y, x2: x, y2: y + 8 }),
      s('line', { x1: x - 10, y1: y + 8, x2: x + 10, y2: y + 8 }),
      s('line', { x1: x - 6, y1: y + 13, x2: x + 6, y2: y + 13 }),
      s('line', { x1: x - 2, y1: y + 18, x2: x + 2, y2: y + 18 }),
      s('text', { x, y: y - 8, class: 'gnd-rail-text', 'text-anchor': 'middle' }, 'GND'),
    ),
  ];
}

/**
 * 盤面を svg に描き直す。svg の中身は毎回作り直す(viewBox は触らない)。
 * stage を渡すと、置き場所の印(T74)と、動かせる固定部品・OUT の印(鍵を消す・タグに ⠿ か鍵。T88)を描く。
 * 渡さなければ(想定解を見る)固定部品にはすべて鍵、タグには印なし。
 * box(既定は stage.blackBox)があれば箱を描き、箱の部品・配線(id が box-)は描かない(T106)。
 */
export function renderBoard(
  svg: SVGSVGElement,
  board: BoardState,
  markers: Marker[],
  view: BoardView,
  movingIds: ReadonlySet<string> = new Set(),
  switchAt?: SwitchAt,
  stage?: StageDef,
  box: BlackBoxDef | undefined = stage?.blackBox,
  named: ReadonlySet<string> = stage ? namedPointLabels(stage) : new Set(),
): void {
  const shown = withoutBlackBox(board);
  const solved = box ? withBoxContents(shown, box) : shown; // 端子の点につないだ配線を浮いた端点にしない
  const movableParts = stage ? movableFixedPartIds(stage) : null;
  const movableMarkers = stage ? movableMarkerLabels(stage) : null;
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
  const floating = new Set(floatingEnds(solved, markers).map((p) => `${p.x},${p.y}`));
  const endDot = (p: { x: number; y: number }, fixed?: boolean): SVGElement => {
    const f = fixed ? ' fixed' : '';
    return floating.has(`${p.x},${p.y}`)
      ? s('circle', { cx: px(p.x), cy: px(p.y), r: 4, class: `wire-end floating${f}` })
      : s('circle', { cx: px(p.x), cy: px(p.y), r: 3.5, class: `wire-end${f}` });
  };
  const wires: SVGElement[] = [];
  for (const w of shown.wires) {
    wires.push(
      s('line', {
        x1: px(w.from.x),
        y1: px(w.from.y),
        x2: px(w.to.x),
        y2: px(w.to.y),
        class: w.fixed ? 'wire fixed' : 'wire',
        'data-wire': w.id,
      }),
      endDot(w.from, w.fixed),
      endDot(w.to, w.fixed),
    );
  }

  const names = stage?.lab ? new Map(labAmmeterNames(shown).map((n) => [n.id, n.label])) : undefined; // 実験室の電流計の名前(T183)
  const partNames = stage?.partNames ? new Map(Object.entries(stage.partNames)) : undefined; // 信号源の名札(T276)
  const notes = layoutAnnotations(shown, markers, boardRect(view.cols, view.rows), names, partNames);
  const parts = shown.parts.flatMap((p) => renderPart(p, notes.get(p.id), p.fixed === true && !movableParts?.has(p.id), switchAt, board.repaired?.includes(p.id)));
  const dots = junctionPoints(solved, markers).filter((p) => outsideBox(box, p)).map(junctionDot);
  // つながっていない端子の印(動かしている部品のぶんは出さない)
  const open = openTerminals(solved, markers)
    .filter((o) => !movingIds.has(o.partId) && outsideBox(box, o.point))
    .map((o) => s('circle', { cx: px(o.point.x), cy: px(o.point.y), r: 7, class: 'terminal-open' }));
  const marks = markers.flatMap((m) => renderMarker(m, markers, movableMarkers ? (movableMarkers.has(m.label) ? 'grip' : 'lock') : null, named.has(m.label)));
  // レールは配線・部品より下に描く(端子や配線の端点がレールの上に見えるように)
  svg.replaceChildren(s('g', { class: 'grid' }, ...grid), ...renderRail(markers), ...renderSlots(stage?.slots, board), ...(box ? renderBlackBox(box) : []), ...wires, ...parts, ...renderCrossings(shown, markers), ...(box ? renderBoxTerminals(box) : []), ...open, ...dots, ...marks);
}

/** スイッチ・切替スイッチの記号だけを描き直す(演出中、状態が変わったものだけ。T71)。 */
export function updateSwitchSymbols(svg: SVGSVGElement, board: BoardState, switchAt: SwitchAt, changed?: ReadonlySet<string>): void {
  for (const p of board.parts) {
    if (p.type !== 'switch' && p.type !== 'spdt') continue;
    if (changed && !changed.has(p.id)) continue;
    const g = svg.querySelector(`g.part[data-part="${CSS.escape(p.id)}"]`);
    g?.replaceChildren(...symbolShapes(p.type, p.params, p.rot, switchAt(p)));
  }
}
