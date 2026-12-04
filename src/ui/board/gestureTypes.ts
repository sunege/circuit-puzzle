import type { BoardState, GridPoint, PlacedPart } from '../../board/model';
import type { WireAxis } from '../wiring';
import type { EraseState } from './eraseGesture';
import type { MarkerDrag } from './markerDrag';
import type { SelectionDrag } from './selectionDrag';

/** 盤面のポインタ操作の状態(gesture.ts が 1 つだけ持つ)。 */
export type Gesture =
  | {
      kind: 'press';
      pointerId: number;
      startClient: { x: number; y: number };
      partId: string | null;
      wireId: string | null;
      /** 押した位置の接続点(部品本体より優先。ここからドラッグすると配線が始まる)。 */
      point: GridPoint | null;
      /** テスター中に押した位置のピンを立てられる点。 */
      pin: GridPoint | null;
      /** 何もない所からのドラッグが範囲選択になる(「範囲」がオン、または Shift)。 */
      select: boolean;
      /** 押した位置の、動かせる OUT のタグのラベル(ここからドラッグすると OUT を動かす。T88)。 */
      tag: string | null;
      /** 押した位置が、まとめて選んだ部品か配線(ここからドラッグすると全体を動かす。T211)。 */
      onSel: boolean;
    }
  | ({ kind: 'moveSel'; pointerId: number } & SelectionDrag)
  | ({ kind: 'marker'; pointerId: number } & MarkerDrag)
  | { kind: 'select'; pointerId: number; start: { x: number; y: number } }
  | ({ kind: 'erase' } & EraseState)
  | {
      kind: 'wire';
      pointerId: number;
      from: GridPoint;
      /** 押した位置(ワールド座標)。曲がり角の向きを決める基準。 */
      start: { x: number; y: number };
      world: { x: number; y: number };
      /** 最初に 0.5 マス動いた向き。まだ動いていなければ null(プレビューは横が先)。 */
      axis: WireAxis | null;
    }
  | { kind: 'pan'; pointerId: number; last: { x: number; y: number } }
  | { kind: 'drag'; pointerId: number; part: PlacedPart; startWorld: { x: number; y: number }; base: BoardState; turned?: boolean };

/** 配線中の操作。 */
export type WireGesture = Extract<Gesture, { kind: 'wire' }>;
