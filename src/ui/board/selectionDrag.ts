import type { BoardState, GridPoint } from '../../board/model';
import type { HitTarget } from '../hit';
import { hitPart } from '../placement';
import { pushBoard } from '../state';
import { hitWire } from '../wiring';
import type { Ghost, InteractionCtx } from './context';
import { CELL } from './geometry';
import type { MultiSelection } from './multiSelect';
import { moveSelection } from './selectionMove';

// 範囲で選んだ部品と配線のドラッグ(T211)。指に合わせて格子単位でずらし、離したら置ければ履歴に 1 件。

export interface SelectionDrag {
  sel: MultiSelection;
  /** 押した位置(ワールド座標)。 */
  startWorld: { x: number; y: number };
  /** ドラッグを始めたときの盤面。 */
  base: BoardState;
  /** 今のずらし量(マス)。 */
  dx: number;
  dy: number;
  /** 今の位置に置けない理由(置けるなら null)。 */
  reason: string | null;
}

/** 置けない位置に出す影(部品は赤い影、配線は赤い線)。 */
export interface MoveGhost {
  parts: Ghost[];
  wires: { from: GridPoint; to: GridPoint }[];
}

/** 接続点の真上とみなす距離(画面 px)。これより離れていれば、選んだ配線・部品の上のドラッグは全体の移動。 */
const POINT_EXACT_PX = 10;

/**
 * 押した位置(ワールド座標 w。hit は pickTarget の結果)が、まとめて選んだ部品か配線の上か。
 * 接続点の当たりは広い(画面 22 px)ので、短い配線では真ん中も接続点に当たる。点の真上(画面 10 px 以内)でなければ、
 * その下の配線・部品が選んだものなら true(点の真上からのドラッグは今までどおり配線)。
 */
export function pressOnSelection(board: BoardState, multi: MultiSelection | null, hit: HitTarget, w: { x: number; y: number }, scale: number): boolean {
  if (!multi) return false;
  if (hit.kind === 'part') return multi.parts.includes(hit.id);
  if (hit.kind === 'wire') return multi.wires.includes(hit.id);
  if (hit.kind !== 'point') return false;
  if (Math.hypot(w.x - hit.point.x * CELL, w.y - hit.point.y * CELL) * scale <= POINT_EXACT_PX) return false;
  const wire = hitWire(board, w.x, w.y, scale);
  const part = hitPart(board, w.x, w.y, scale);
  return (wire !== null && multi.wires.includes(wire)) || (part !== null && multi.parts.includes(part));
}

/** まとめて選んだものを押した位置からドラッグを始める。選択がなければ null。 */
export function startSelectionDrag(ctx: InteractionCtx, startWorld: { x: number; y: number }): SelectionDrag | null {
  const sel = ctx.multi;
  return sel ? { sel, startWorld, base: ctx.present(), dx: 0, dy: 0, reason: null } : null;
}

function ghostOf(base: BoardState, sel: MultiSelection, dx: number, dy: number): MoveGhost {
  const parts = base.parts.filter((p) => sel.parts.includes(p.id) && !p.fixed).map((p): Ghost => ({ type: p.type, x: p.x + dx, y: p.y + dy, rot: p.rot, valid: false }));
  const wires = base.wires
    .filter((w) => sel.wires.includes(w.id) && !w.fixed)
    .map((w) => ({ from: { x: w.from.x + dx, y: w.from.y + dy }, to: { x: w.to.x + dx, y: w.to.y + dy } }));
  return { parts, wires };
}

/** 指の位置(ワールド座標)に合わせる: 置けるなら仮の盤面、置けなければ赤い影。ずらし量が変わったら true。 */
export function updateSelectionDrag(ctx: InteractionCtx, g: SelectionDrag, world: { x: number; y: number }): boolean {
  const dx = Math.round((world.x - g.startWorld.x) / CELL);
  const dy = Math.round((world.y - g.startWorld.y) / CELL);
  if (dx === g.dx && dy === g.dy) return false;
  g.dx = dx;
  g.dy = dy;
  const r = moveSelection(g.base, ctx.opts.stage, g.sel, dx, dy);
  if (r.ok) {
    g.reason = null;
    ctx.override = r.board === g.base ? null : r.board;
    ctx.moveGhost = null;
  } else {
    g.reason = r.reason;
    ctx.override = null;
    ctx.moveGhost = ghostOf(g.base, g.sel, dx, dy);
  }
  return true;
}

/** 指を離した: 置けたら履歴に 1 件(選択はそのまま付いていく)、置けなければ理由を出して元のまま。 */
export function endSelectionDrag(ctx: InteractionCtx, g: SelectionDrag, flash: (message: string) => void): void {
  const next = ctx.override;
  ctx.override = null;
  ctx.moveGhost = null;
  if (g.reason) flash(g.reason);
  else if (next && next !== g.base) pushBoard(ctx.opts.store, next);
}
