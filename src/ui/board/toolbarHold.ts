// 選んだ部品のツールバーを、選んでいる間は同じ場所に出しておくための基準。純粋(DOM なし)。
import { rotatePart } from '../../board/model';
import type { BoardState, PlacedPart } from '../../board/model';
import { movableFixedPartIds } from '../../stages/fixtures';
import type { StageDef } from '../../stages/types';
import { rotateCheck } from '../placement';
import { partBox } from './geometry';
import type { Rect } from './geometry';
import type { Size, ViewState } from './viewState';

/** 回し続けたときの位置を調べる回数の上限(ずれながら回るときは、4 回で元に戻らない)。 */
const MAX_TURNS = 12;

const unionRect = (rects: readonly Rect[]): Rect => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
};

const EPS = 0.01;
const contains = (a: Rect, b: Rect): boolean =>
  b.x >= a.x - EPS && b.y >= a.y - EPS && b.x + b.w <= a.x + a.w + EPS && b.y + b.h <= a.y + a.h + EPS;

/**
 * 部品を回し続けたときに通る枠をすべて囲む長方形(ワールド座標)。その場で回した 4 方向と、
 * 盤の端や隣の部品に当たってずれながら回る位置(`rotateCheck`)の両方を含む。回せない面(故障の面)では今の枠。
 */
export function turningBox(board: BoardState, stage: StageDef, part: PlacedPart): Rect {
  const boxes = [partBox(part)];
  if (stage.fault) return boxes[0];
  let alone: BoardState = { parts: [part], wires: [] };
  for (let i = 0; i < 3; i++) {
    alone = rotatePart(alone, part.id, undefined, { allowFixed: true });
    boxes.push(partBox(alone.parts[0]));
  }
  const movable = movableFixedPartIds(stage);
  const seen = new Set<string>();
  let now = board;
  for (let i = 0; i < MAX_TURNS; i++) {
    const turned = rotateCheck(now, stage, part.id, movable);
    const p = turned.ok ? turned.board.parts.find((q) => q.id === part.id) : undefined;
    if (!turned.ok || !p) break;
    const key = `${p.x},${p.y},${p.rot}`;
    if (seen.has(key)) break;
    seen.add(key);
    boxes.push(partBox(p));
    now = turned.board;
  }
  return unionRect(boxes);
}

export interface ToolbarHold {
  /** 基準の長方形(ワールド座標)。同じ部品を選んでいて、回す・値を変えるだけの間は同じものを返す。 */
  anchorOf(part: PlacedPart, board: BoardState): Rect;
  /** 避ける長方形。基準と同じ間は、表示の位置・拡大率・広さが変わらない限り、最初に測ったものを返す(後から出た知らせで動かさない)。 */
  avoidOf(view: ViewState, area: Size, measure: () => Rect[]): Rect[];
  /** 選択を外した・部品をドラッグしたとき: 次は決め直す。 */
  reset(): void;
}

export function createToolbarHold(stage: StageDef): ToolbarHold {
  let held: { part: PlacedPart; rect: Rect } | null = null;
  let avoid: { key: string; rects: Rect[] } | null = null;
  /** 同じ部品が、その場か、回して動いた位置にいるか(元に戻すなどで動いたときは決め直す)。 */
  const stays = (h: { part: PlacedPart; rect: Rect }, p: PlacedPart): boolean =>
    h.part.id === p.id &&
    h.part.type === p.type &&
    (h.part.rot !== p.rot || (h.part.x === p.x && h.part.y === p.y)) &&
    contains(h.rect, partBox(p));
  return {
    anchorOf(part, board) {
      if (held && stays(held, part)) {
        held.part = part;
      } else {
        held = { part, rect: turningBox(board, stage, part) };
        avoid = null;
      }
      return held.rect;
    },
    avoidOf(view, area, measure) {
      const key = [view.scale, view.x, view.y, area.w, area.h].join('|');
      if (avoid?.key !== key) avoid = { key, rects: measure() };
      return avoid.rects;
    },
    reset() {
      held = null;
      avoid = null;
    },
  };
}
