import type { BoardConstraints, BoardState, Marker, PartType, PlacedPart, StageProbe } from '../board/model';
import type { JudgeSpec } from '../judge/judge';
import type { SpdtEvent, SwitchEvent } from '../sim/types';

export type { StageProbe } from '../board/model';

export interface StageDef {
  id: number; // 1..10
  title: string; // 例: "電池をつなぐ"
  goal: string; // プレイヤーに見せる目標文
  durationS: number;
  judge: JudgeSpec;
  board: { cols: number; rows: number };
  markers: Marker[]; // GND は必ず 1 つ
  fixedParts: PlacedPart[]; // fixed: true
  probes: StageProbe[];
  limits: Partial<Record<PartType, number>>; // 書いていない種類は 0 個
  allowedValues?: Partial<Record<'battery' | 'resistor' | 'capacitor', number[]>>;
  switchEvents?: { switch?: SwitchEvent[]; spdt?: SpdtEvent[] };
  debut?: Partial<Record<PartType, number>>; // 初登場で無料支給する素子と個数
  hint: string; // 「式を見る」の中身
  circuitName: string; // クリア後に明かす回路の名前
  reference: BoardState; // 想定解(固定部品は含めない)
}

/** `validateBoard` に渡す制約。StageDef は board.cols / board.rows を持つので組み替える。 */
export function constraintsOf(stage: StageDef): BoardConstraints {
  const c: BoardConstraints = { cols: stage.board.cols, rows: stage.board.rows, limits: stage.limits };
  if (stage.allowedValues) c.allowedValues = stage.allowedValues;
  return c;
}
