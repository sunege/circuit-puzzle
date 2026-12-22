// 指のドラッグで見せる範囲(拡大鏡の中央)と、ガイド線の行・列を決める(T375)。DOM に触れない。
import { terminalPositions } from '../../board/model';
import type { BoardState, PlacedPart } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import type { StageDef } from '../../stages/types';
import type { Ghost, InteractionCtx } from './context';
import { CELL, partBox } from './geometry';
import type { Rect } from './geometry';
import type { WireGesture } from './gestureTypes';
import { wirePlan } from './overlay';

/** 拡大鏡とガイド線を出すドラッグ。範囲選択・消しゴム・まとめて動かす・パン・値のスライダーはここに入らない。 */
export type AidDrag =
  | { kind: 'wire'; wire: WireGesture }
  /** 盤の上の部品の移動。 */
  | { kind: 'part'; partId: string }
  /** OUT・測定点のタグの移動。 */
  | { kind: 'marker'; label: string }
  /** トレイからのドラッグ(盤の上にいる間だけ影がある)。 */
  | { kind: 'tray' };

export interface AidState {
  stage: StageDef;
  /** 履歴の現在値。 */
  board: BoardState;
  /** 描いている盤面(移動中は仮の盤面)。 */
  shown: BoardState;
  ghost: Ghost | null;
  markerGhost: InteractionCtx['markerGhost'];
}

export interface AidTarget {
  /** 拡大鏡の中央に入れる範囲(ワールド座標。点なら大きさ 0)。 */
  box: Rect;
  /** ガイド線を引く列と行(格子の番号)。 */
  cols: number[];
  rows: number[];
}

const point = (x: number, y: number): AidTarget => ({ box: { x: x * CELL, y: y * CELL, w: 0, h: 0 }, cols: [x], rows: [y] });

const ends = (values: number[]): number[] => [...new Set([Math.min(...values), Math.max(...values)])];

function partTarget(p: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>): AidTarget {
  const terms = terminalPositions(p as PlacedPart);
  return { box: partBox(p), cols: ends(terms.map((t) => t.x)), rows: ends(terms.map((t) => t.y)) };
}

/** 置き先がない(盤の外など)ときと、ドラッグしていないときは null。置けない位置の影も置き先として返す。 */
export function aidTarget(drag: AidDrag | null, state: AidState): AidTarget | null {
  if (!drag) return null;
  const { stage, board, shown, ghost, markerGhost } = state;
  switch (drag.kind) {
    case 'wire': {
      const { end } = wirePlan(drag.wire, board, stage);
      return end ? point(end.x, end.y) : null;
    }
    case 'part': {
      const part = ghost ?? shown.parts.find((p) => p.id === drag.partId);
      return part ? partTarget(part) : null;
    }
    case 'marker': {
      const m = markerGhost ?? stageMarkers(stage, shown).find((q) => q.label === drag.label && !q.rail);
      return m ? point(m.x, m.y) : null;
    }
    case 'tray':
      return ghost ? partTarget(ghost) : null;
  }
}
