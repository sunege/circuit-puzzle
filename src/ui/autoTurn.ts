import { rotateOffset } from '../board/shape';
import { movePart, rotatePart } from '../board/model';
import type { BoardState, Rot } from '../board/model';
import type { ItemKey } from '../board/items';
import { placementConflict } from '../board/layout';
import { partBoxProblem } from '../board/blackBox';
import { insideBoard, moveCheck, placeCheck } from './placement';
import type { EditResult } from './placement';
import type { SaveData } from '../game/progress';

// 置けない向きなら、回して置ける向きを自動で選ぶ(T206)。純粋な計算。位置はずらさない。

type Stage = Parameters<typeof placeCheck>[1];

/** 試す回し方の順(90° → 270° → 180°)。 */
const TURNS: readonly number[] = [90, 270, 180];

/** 重なり・盤の外・箱の中など、向きで変わりうる理由か(上限・品物が尽きた・置けない種類・固定部品は回さない)。 */
function isGeometryReason(reason: string, notTurnable: string): boolean {
  return reason !== notTurnable && reason !== 'この部品は置けません' && reason !== '動かせません';
}

/** 中心(rot 0 の局所 (1,0))を動かさずに、rot 0 から to へ向きを変えたときの基準点。 */
function turnedOrigin(x: number, y: number, to: Rot): { x: number; y: number } {
  const [cx, cy] = rotateOffset(1, 0, 0);
  const [nx, ny] = rotateOffset(1, 0, to);
  return { x: x + cx - nx, y: y + cy - ny };
}

/**
 * 置く。rot 0 で置けなければ、理由が重なり・盤の外のときだけ 90°・270°・180° を試す。
 * 最初に置けた向きで置き turned: true を返す。どれもだめなら rot 0 のときの理由。
 */
export function placeTurned(
  board: BoardState,
  stage: Stage,
  key: ItemKey,
  x: number,
  y: number,
  save?: SaveData,
): EditResult & { rot?: Rot; turned?: boolean } {
  const first = placeCheck(board, stage, key, x, y, save);
  if (first.ok || !isGeometryReason(first.reason, 'これ以上は置けません')) return first;
  for (const t of TURNS) {
    const rot = t as Rot;
    const o = turnedOrigin(x, y, rot);
    const r = placeCheck(board, stage, key, o.x, o.y, save, rot);
    if (r.ok) return { ...r, rot, turned: true };
  }
  return first;
}

/**
 * 動かす。今の向きで動かせなければ、今の向き +90°・+270°・+180° を試す(中心は動かさない)。
 * 回して動かせたら turned: true。
 */
export function moveTurned(
  board: BoardState,
  stage: Stage,
  id: string,
  x: number,
  y: number,
  movable?: ReadonlySet<string>,
): EditResult & { rot?: Rot; turned?: boolean } {
  const first = moveCheck(board, stage, id, x, y, movable);
  const part = board.parts.find((p) => p.id === id);
  if (first.ok || !part || !isGeometryReason(first.reason, '動かせません')) return first;
  const fixed = part.fixed === true;
  const there = movePart(board, id, x, y, { allowFixed: fixed });
  for (const t of TURNS) {
    let next = there;
    for (let k = 0; k < t / 90; k++) next = rotatePart(next, id, { dx: 0, dy: 0 }, { allowFixed: fixed });
    const turned = next.parts.find((p) => p.id === id);
    if (!turned || !insideBoard(turned, stage.board.cols, stage.board.rows)) continue;
    if (placementConflict(next, turned, id, stage.ground?.y) ?? partBoxProblem(stage.blackBox, turned)) continue;
    return { ok: true, board: next, rot: turned.rot, turned: true };
  }
  return first;
}
