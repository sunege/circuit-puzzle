import type { BoardState, GridPoint, PlacedPart } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import { connectionPoints, planBlocked, planWire, wireTarget } from '../wiring';
import type { Ghost } from './context';
import { CELL, partBox, selectionFrame } from './geometry';
import type { Rect } from './geometry';
import { markerTagRect } from './labels';
import type { MultiSelection } from './multiSelect';
import type { MoveGhost } from './selectionDrag';
import type { WireGesture } from './gestureTypes';
import { symbolShapes } from './symbols';
import { s } from './svg';

const wireLine = (a: GridPoint, b: { x: number; y: number }, cls: string): SVGElement =>
  s('line', { x1: a.x * CELL, y1: a.y * CELL, x2: b.x, y2: b.y, class: cls });
const gridLine = (a: GridPoint, b: GridPoint, cls: string): SVGElement => wireLine(a, { x: b.x * CELL, y: b.y * CELL }, cls);

const partTransform = (x: number, y: number, rot: number): string => `translate(${x * CELL} ${y * CELL}) rotate(${rot})`;

function selectionShape(part: PlacedPart): SVGElement {
  const f = selectionFrame(part.type);
  return s(
    'g',
    { class: 'selection', transform: partTransform(part.x, part.y, part.rot) },
    s('rect', { x: f.x, y: f.y, width: f.w, height: f.h, rx: 8 }),
  );
}

function ghostShape(g: Ghost): SVGElement {
  return s(
    'g',
    { class: g.valid ? 'part ghost' : 'part ghost invalid', transform: partTransform(g.x, g.y, g.rot) },
    ...symbolShapes(g.type, undefined, g.rot),
  );
}

/** 配線中の指の位置から、終点(格子点。盤の外なら null)と L 字の線分を決める。 */
export function wirePlan(g: WireGesture, board: BoardState, stage: StageDef) {
  const points = [...connectionPoints(board, stageMarkers(stage, board)), ...(stage.blackBox?.terminals ?? [])]; // 箱の端子にも吸い付く(T106)
  const end = wireTarget(points, g.world.x, g.world.y, stage.board.cols, stage.board.rows);
  const segments = end ? planWire(g.from, end, g.axis ?? 'h') : [];
  return { points, end, segments, blocked: end !== null && planBlocked(board, segments, stage.blackBox) };
}

/** 配線中の重ね描き: すべての接続点の印、終点の強調、指に追従する L 字のプレビュー線(置けないときは赤)。 */
function wiringShapes(g: WireGesture, board: BoardState, stage: StageDef): SVGElement[] {
  const { points, end, segments, blocked } = wirePlan(g, board, stage);
  const out: SVGElement[] = points.map((p) => s('circle', { cx: p.x * CELL, cy: p.y * CELL, r: 11, class: 'conn-point' }));
  if (end) {
    out.push(s('circle', { cx: end.x * CELL, cy: end.y * CELL, r: 13, class: blocked ? 'conn-target invalid' : 'conn-target' }));
    for (const seg of segments) out.push(gridLine(seg.from, seg.to, blocked ? 'wire-preview invalid' : 'wire-preview'));
  } else {
    out.push(wireLine(g.from, g.world, 'wire-preview invalid')); // 盤の外
  }
  return out;
}

/** 指のドラッグの間のガイド線(T375)。置き先の列と行を通って、盤の端(bounds)まで引く。 */
export function guideShapes(cols: readonly number[], rows: readonly number[], bounds: Rect): SVGElement[] {
  const line = (x1: number, y1: number, x2: number, y2: number): SVGElement => s('line', { x1, y1, x2, y2, class: 'touch-guide' });
  return [
    ...cols.map((x) => line(x * CELL, bounds.y, x * CELL, bounds.y + bounds.h)),
    ...rows.map((y) => line(bounds.x, y * CELL, bounds.x + bounds.w, y * CELL)),
  ];
}

export interface OverlayState {
  selected: string | null;
  selectedWire: string | null;
  /** 配線中ならその操作。 */
  wiring: WireGesture | null;
  ghost: Ghost | null;
  /** まとめて選んだものを置けない位置の赤い影(T211)。 */
  moveGhost?: MoveGhost | null;
  /** まとめて選んだもの。 */
  multi?: MultiSelection | null;
  /** 範囲選択の長方形(ワールド座標)。 */
  rect?: Rect | null;
  /** 消しゴムで通った部品と配線(薄く見せる)。 */
  erasing?: MultiSelection | null;
  /** 選んだ測定点(輪を重ねる。T90)。 */
  selectedMarker?: string | null;
  /** OUT を置けない位置の赤い影(T88)。 */
  markerGhost?: { label: string; x: number; y: number } | null;
}

/** OUT のドラッグで置けない位置の影: 点の輪と、タグの形の枠(赤)。 */
function markerGhostShape(g: { label: string; x: number; y: number }, stage: StageDef, shown: BoardState): SVGElement {
  const at = { label: g.label, x: g.x, y: g.y };
  const tag = markerTagRect(at, stageMarkers(stage, shown));
  return s(
    'g',
    { class: 'marker-ghost invalid' },
    s('circle', { cx: g.x * CELL, cy: g.y * CELL, r: 8 }),
    s('rect', { x: tag.x0, y: tag.y0, width: tag.x1 - tag.x0, height: tag.y1 - tag.y0, rx: 4 }),
  );
}

/**
 * 選択の枠・選択中の配線・配線のプレビュー・置く位置の影を svg に重ねる(draw の後に呼ぶ)。
 * `board` は履歴の現在値、`shown` は描いた盤面(移動中は仮の盤面)。
 */
export function drawOverlay(svg: SVGSVGElement, stage: StageDef, o: OverlayState, board: BoardState, shown: BoardState): void {
  const sel = o.selected ? shown.parts.find((p) => p.id === o.selected) : undefined;
  if (sel) svg.append(selectionShape(sel));
  const selWire = o.selectedWire ? shown.wires.find((w) => w.id === o.selectedWire) : undefined;
  if (selWire) {
    svg.append(wireLine(selWire.from, { x: selWire.to.x * CELL, y: selWire.to.y * CELL }, 'wire selected'));
  }
  for (const id of o.multi?.parts ?? []) {
    const p = shown.parts.find((q) => q.id === id);
    if (p) svg.append(selectionShape(p));
  }
  for (const id of o.multi?.wires ?? []) {
    const w = shown.wires.find((q) => q.id === id);
    if (w) svg.append(wireLine(w.from, { x: w.to.x * CELL, y: w.to.y * CELL }, 'wire selected'));
  }
  for (const id of o.erasing?.parts ?? []) {
    const p = shown.parts.find((q) => q.id === id);
    if (p) {
      const b = partBox(p);
      svg.append(s('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 6, class: 'part-erasing' }));
    }
  }
  for (const id of o.erasing?.wires ?? []) {
    const w = shown.wires.find((q) => q.id === id);
    if (w) svg.append(wireLine(w.from, { x: w.to.x * CELL, y: w.to.y * CELL }, 'wire erasing'));
  }
  if (o.rect) svg.append(s('rect', { x: o.rect.x, y: o.rect.y, width: o.rect.w, height: o.rect.h, class: 'select-rect' }));
  if (o.wiring) svg.append(...wiringShapes(o.wiring, board, stage));
  if (o.ghost) svg.append(ghostShape(o.ghost));
  for (const w of o.moveGhost?.wires ?? []) svg.append(gridLine(w.from, w.to, 'wire-preview invalid'));
  for (const g of o.moveGhost?.parts ?? []) svg.append(ghostShape(g));
  const selMarker = o.selectedMarker ? stageMarkers(stage, shown).find((m) => m.label === o.selectedMarker && !m.rail) : undefined;
  if (selMarker) svg.append(s('circle', { cx: selMarker.x * CELL, cy: selMarker.y * CELL, r: 14, class: 'marker-sel' }));
  if (o.markerGhost) svg.append(markerGhostShape(o.markerGhost, stage, shown));
}
