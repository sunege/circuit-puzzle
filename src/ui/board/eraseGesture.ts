import type { BoardState, GridPoint } from '../../board/model';
import { pushBoard } from '../state';
import { CELL } from './geometry';
import { hitPart } from '../placement';
import { hitFixedWire, hitWire } from '../wiring';
import type { InteractionCtx } from './context';
import { removeSelection } from './multiSelect';
import type { MultiSelection } from './multiSelect';

// 消しゴム(なぞった配線と部品を消す)と、PC の右クリックで消す操作。

type Point = { x: number; y: number };

/** 消しゴムの操作の状態。ids は指が通った(薄く見せる)部品と配線。 */
export interface EraseState {
  pointerId: number;
  parts: Set<string>;
  wires: Set<string>;
  last: Point;
}

/**
 * 指が from から to へ動く間に通った、固定でない部品と配線(速く動かしても飛ばさないよう画面上 6 px ごとに調べる)。
 * 動かせる固定部品(電源・OUT)も含めない。押しただけなら from = to で、その点の 1 つ。
 */
export function eraseTargets(board: BoardState, from: Point, to: Point, scale: number): MultiSelection {
  const steps = Math.max(1, Math.ceil((Math.hypot(to.x - from.x, to.y - from.y) * scale) / 6));
  const parts = new Set<string>();
  const wires = new Set<string>();
  for (let i = from.x === to.x && from.y === to.y ? 0 : 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    const part = hitPart(board, x, y, scale);
    if (part) parts.add(part);
    const wire = hitWire(board, x, y, scale);
    if (wire) wires.add(wire);
  }
  return { parts: [...parts], wires: [...wires] };
}

const shown = (st: EraseState): MultiSelection => ({ parts: [...st.parts], wires: [...st.wires] });

function collect(ctx: InteractionCtx, st: EraseState, to: Point, scale: number): void {
  const t = eraseTargets(ctx.present(), st.last, to, scale);
  for (const id of t.parts) st.parts.add(id);
  for (const id of t.wires) st.wires.add(id);
  st.last = to;
  ctx.erasing = shown(st);
}

/** 押した点から消しゴムを始める。 */
export function startErase(ctx: InteractionCtx, pointerId: number, w: Point, scale: number): EraseState {
  const st: EraseState = { pointerId, parts: new Set(), wires: new Set(), last: w };
  collect(ctx, st, w, scale);
  return st;
}

/** なぞって動いた先まで集める。 */
export const moveErase = collect;

/** 選んでいたものが消えるなら選択を外す。 */
function dropSelection(ctx: InteractionCtx, sel: MultiSelection): void {
  if (ctx.selected && sel.parts.includes(ctx.selected)) ctx.selected = null;
  if (ctx.selectedWire && sel.wires.includes(ctx.selectedWire)) ctx.selectedWire = null;
  ctx.multi = null;
}

/** 集めたものをまとめて消す(履歴 1 件)。 */
export function commitErase(ctx: InteractionCtx, sel: MultiSelection): void {
  const board = ctx.present();
  ctx.erasing = null;
  const next = removeSelection(board, sel);
  if (next === board) return;
  dropSelection(ctx, sel);
  pushBoard(ctx.opts.store, next);
}

/** 右クリックの結果。erased は消した、fixed は固定で消せない(文言)、empty は何もない所。 */
export type RightClickResult = { kind: 'erased' } | { kind: 'fixed'; message: string } | { kind: 'empty' };

/** 右クリックした点の部品か配線をすぐ消す。固定なら文言つき、何もなければ empty。 */
export function rightClickErase(ctx: InteractionCtx, w: Point, scale: number): RightClickResult {
  const board = ctx.present();
  const allFixed = new Set(board.parts.filter((p) => p.fixed).map((p) => p.id));
  const partId = hitPart(board, w.x, w.y, scale, allFixed);
  if (partId) {
    if (allFixed.has(partId)) return { kind: 'fixed', message: '固定の部品は消せません' };
    commitErase(ctx, { parts: [partId], wires: [] });
    return { kind: 'erased' };
  }
  const wireId = hitWire(board, w.x, w.y, scale);
  if (wireId) {
    commitErase(ctx, { parts: [], wires: [wireId] });
    return { kind: 'erased' };
  }
  return hitFixedWire(board, w.x, w.y, scale) ? { kind: 'fixed', message: '固定の配線は消せません' } : { kind: 'empty' };
}

/** ワールド座標に一番近い格子点(盤の外なら盤の中に収める)。 */
export function nearestGridPoint(w: Point, cols: number, rows: number): GridPoint {
  const clamp = (v: number, max: number): number => Math.min(max, Math.max(0, v));
  return { x: clamp(Math.round(w.x / CELL), cols - 1), y: clamp(Math.round(w.y / CELL), rows - 1) };
}

/**
 * 盤の右クリック(contextmenu)で消す。ブラウザのメニューは出さない。
 * タッチ・ペンの長押しでも contextmenu が来るので、直前のポインタがマウスのときだけ消す。
 * 戻り値は後始末。
 */
export function attachRightClickErase(
  ctx: InteractionCtx,
  locked: boolean,
  flash: (message: string) => void,
  toWorld: (cx: number, cy: number) => Point,
  pasteAt: (at: GridPoint) => void,
): () => void {
  const { svg, viewport, stage } = ctx.opts;
  let lastType = '';
  const onDown = (e: PointerEvent): void => {
    lastType = e.pointerType;
  };
  const onMenu = (e: MouseEvent): void => {
    e.preventDefault();
    if (locked || lastType !== 'mouse') return;
    const w = toWorld(e.clientX, e.clientY);
    const r = rightClickErase(ctx, w, viewport.getView().scale);
    if (r.kind === 'fixed') flash(r.message);
    // 何もない所なら、コピーしたものをカーソルの近くに貼る(コピーしていなければ pasteAt は何もしない。T265)
    if (r.kind === 'empty') pasteAt(nearestGridPoint(w, stage.board.cols, stage.board.rows));
    ctx.render();
  };
  svg.addEventListener('pointerdown', onDown, true);
  svg.addEventListener('contextmenu', onMenu);
  return () => {
    svg.removeEventListener('pointerdown', onDown, true);
    svg.removeEventListener('contextmenu', onMenu);
  };
}
