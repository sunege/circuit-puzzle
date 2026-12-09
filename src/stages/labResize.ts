// 実験室の盤の大きさを変えるときの盤面のずらし(T93)。純粋なロジック。
import { validateBoard } from '../board/model';
import type { BoardState, GridPoint, PlacedPart } from '../board/model';
import { bodyPositions, terminalPositions } from '../board/shape';
import { constraintsOf } from './types';
import { labStageFor } from './lab';
import type { LabSettings } from './lab';

const shiftPoint = (p: GridPoint, dy: number): GridPoint => ({ x: p.x, y: p.y + dy });

/**
 * 盤の大きさを from → to に変える。下端(GND レール)をそろえるので、部品・配線・動かした OUT を
 * dy = to.rows − from.rows だけ縦にずらす(x はそのまま)。入らない物があれば error(盤面は変えない)。
 */
export function resizeLabBoard(board: BoardState, from: LabSettings, to: LabSettings): { board: BoardState } | { error: string } {
  const dy = to.rows - from.rows;
  const inside = (p: GridPoint): boolean => p.x >= 0 && p.x < to.cols && p.y >= 0 && p.y < to.rows;
  const parts: PlacedPart[] = board.parts.map((p) => ({ ...p, y: p.y + dy }));
  const wires = board.wires.map((w) => ({ ...w, from: shiftPoint(w.from, dy), to: shiftPoint(w.to, dy) }));
  const next: BoardState = { ...board, parts, wires };
  if (board.markerMoves) {
    next.markerMoves = Object.fromEntries(Object.entries(board.markerMoves).map(([k, p]) => [k, shiftPoint(p, dy)]));
  }

  const railY = to.rows - 1;
  const badParts = parts.filter((p) => !terminalPositions(p).every(inside) || !bodyPositions(p).every((b) => inside(b) && b.y !== railY));
  if (badParts.length > 0) {
    return { error: `ボードの外に出る部品が ${badParts.length} 個あります。左上に寄せてから小さくしてください` };
  }
  const badWires = wires.filter((w) => !inside(w.from) || !inside(w.to));
  if (badWires.length > 0) {
    return { error: `ボードの外に出る配線が ${badWires.length} 本あります。左上に寄せてから小さくしてください` };
  }
  const badMarkers = Object.entries(next.markerMoves ?? {}).filter(([, p]) => !inside(p));
  if (badMarkers.length > 0) {
    return { error: `ボードの外に出る測定点が ${badMarkers.length} 個あります(${badMarkers.map(([k]) => k).join('・')})。内側へ動かしてから小さくしてください` };
  }

  // 動かしていない OUT は新しい大きさの位置に置き直される。部品の本体と重なるなら変えられない
  const stage = labStageFor(to);
  const off = board.markerOff ?? [];
  for (const m of stage.markers) {
    if (off.includes(m.label) || next.markerMoves?.[m.label]) continue;
    if (parts.some((p) => bodyPositions(p).some((b) => b.x === m.x && b.y === m.y))) {
      return { error: `測定点 ${m.label} の新しい位置に部品があります。部品を動かしてから変えてください` };
    }
  }
  const issues = validateBoard(next, constraintsOf(stage));
  if (issues.length > 0) return { error: issues[0] };
  return { board: next };
}
