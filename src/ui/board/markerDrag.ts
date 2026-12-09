import type { BoardState, GridPoint } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import { markerCheck } from '../placement';
import { pushBoard } from '../state';
import type { InteractionCtx } from './context';
import { CELL } from './geometry';

// OUT のタグのドラッグ(T88)。指に合わせて格子点へ動かし、離したら markerCheck を通れば履歴に 1 件。

export interface MarkerDrag {
  label: string;
  /** ドラッグを始めたときの OUT の点。 */
  from: GridPoint;
  /** 押した位置(ワールド座標)。 */
  startWorld: { x: number; y: number };
  /** ドラッグを始めたときの盤面。 */
  base: BoardState;
  /** 今の位置に置けない理由(置けるなら null)。 */
  reason: string | null;
}

/** タグを押した位置からドラッグを始める。OUT が見つからなければ null。 */
export function startMarkerDrag(ctx: InteractionCtx, label: string, startWorld: { x: number; y: number }): MarkerDrag | null {
  const base = ctx.present();
  const m = stageMarkers(ctx.opts.stage, base).find((q) => q.label === label && !q.rail);
  return m ? { label, from: { x: m.x, y: m.y }, startWorld, base, reason: null } : null;
}

/** 指の位置(ワールド座標)に合わせる: 置けるなら仮の盤面で OUT だけを動かし(配線は動かさない)、置けなければ赤い影。 */
export function updateMarkerDrag(ctx: InteractionCtx, g: MarkerDrag, world: { x: number; y: number }): void {
  const to = { x: g.from.x + Math.round((world.x - g.startWorld.x) / CELL), y: g.from.y + Math.round((world.y - g.startWorld.y) / CELL) };
  const r = markerCheck(g.base, ctx.opts.stage, g.label, to);
  if (r.ok) {
    g.reason = null;
    ctx.override = r.board === g.base ? null : r.board;
    ctx.markerGhost = null;
  } else {
    g.reason = r.reason;
    ctx.override = null;
    ctx.markerGhost = { label: g.label, ...to };
  }
}

/** 指を離した: 置けたら履歴に 1 件、置けなければ理由を出して元のまま。 */
export function endMarkerDrag(ctx: InteractionCtx, g: MarkerDrag, flash: (message: string) => void): void {
  const next = ctx.override;
  ctx.override = null;
  ctx.markerGhost = null;
  if (g.reason) flash(g.reason);
  else if (next && next !== g.base) pushBoard(ctx.opts.store, next);
}
