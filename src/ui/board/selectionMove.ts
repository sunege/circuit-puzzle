import { partBoxProblem, wireBoxProblem } from '../../board/blackBox';
import { CONFLICT_PART, placementConflict, wireBlocked } from '../../board/layout';
import { normalizeWires } from '../../board/model';
import type { BoardState, GridPoint } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { insideBoard } from '../placement';
import type { EditResult } from '../placement';
import type { MultiSelection } from './multiSelect';

// 範囲で選んだ部品と配線をまとめて平行移動する(T211)。純粋な計算。DOM には触れない。

export type StageLike = Pick<StageDef, 'board' | 'blackBox'> & { ground?: StageDef['ground'] };

const REASON_OUTSIDE = 'ボードの外には置けません';

/**
 * 選んだ部品(固定でないもの)と配線(固定でないもの)を (dx, dy) マスずらす。
 * 選んでいない配線は、端が動かした部品の端子にあっても動かさない(T203 と同じ。切れる)。
 * 動かした部品ごとに、盤の外・動かしていない部品や配線との重なり(GND の行も)・箱の中を調べ、
 * 動かした配線も盤の外・部品の本体を通る・箱の中を調べる。だめなら最初の理由。
 * (0, 0)・動かすものがないときは同じ盤面。id は変えない。
 */
export function moveSelection(board: BoardState, stage: StageLike, sel: MultiSelection, dx: number, dy: number): EditResult {
  if (dx === 0 && dy === 0) return { ok: true, board };
  const partIds = new Set(sel.parts.filter((id) => board.parts.some((p) => p.id === id && !p.fixed)));
  const wireIds = new Set(sel.wires.filter((id) => board.wires.some((w) => w.id === id && !w.fixed)));
  if (partIds.size === 0 && wireIds.size === 0) return { ok: true, board };
  const shift = (p: GridPoint): GridPoint => ({ x: p.x + dx, y: p.y + dy });
  const next: BoardState = {
    ...board,
    parts: board.parts.map((p) => (partIds.has(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p)),
    wires: board.wires.map((w) => (wireIds.has(w.id) ? { ...w, from: shift(w.from), to: shift(w.to) } : w)),
  };
  const bad = movedProblem(next, stage, partIds, wireIds);
  if (bad) return { ok: false, reason: bad };
  return { ok: true, board: normalizeWires(next) };
}

/**
 * 動かした(または貼った)部品・配線(id の集合)が置けるか調べる。置けなければ最初の理由、置けるなら null。
 * 盤の外・動かしていない部品や配線との重なり(GND の行も)・箱の中・配線が部品の本体を通る、を見る。
 * 動かしたものどうしはもとから重なっていない前提。移動(moveSelection)と貼り付け(clipboard.ts)が使う。
 */
export function movedProblem(next: BoardState, stage: StageLike, partIds: ReadonlySet<string>, wireIds: ReadonlySet<string>): string | null {
  const { cols, rows } = stage.board;
  for (const part of next.parts) {
    if (!partIds.has(part.id)) continue;
    if (!insideBoard(part, cols, rows)) return REASON_OUTSIDE;
    // 動かした部品どうしはもとから重なっていないので、そのまま next で調べてよい
    const conflict = placementConflict(next, part, part.id, stage.ground?.y) ?? partBoxProblem(stage.blackBox, part);
    if (conflict) return conflict;
  }
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows;
  for (const w of next.wires) {
    if (!wireIds.has(w.id)) continue;
    if (!inside(w.from) || !inside(w.to)) return REASON_OUTSIDE;
    if (wireBlocked(next, w.from, w.to)) return CONFLICT_PART;
    const box = wireBoxProblem(stage.blackBox, w.from, w.to);
    if (box) return box;
  }
  return null;
}
