// 実験室(T72): 目標なしで自由に組んで波形を見る面。allStages() には入れない。
import type { BoardState } from '../board/model';
import type { SourceParams } from '../sim/types';
import type { StageDef } from './types';
import { validateStage } from './validate';

export const LAB_STAGE_ID = 900;

/** 実験室の固定の信号源の部品 id。 */
export const LAB_SOURCE_ID = 'v1';

/** 信号源の初期値。 */
export const LAB_DEFAULT_SOURCE: SourceParams = { wave: 'sine', amplitude: 5, hz: 1 };

/** 信号源の波の形・大きさ(V)・速さ(Hz)の選べる値。 */
export const LAB_AMPLITUDES: readonly number[] = [1, 2, 5, 9];
export const LAB_HZS: readonly number[] = [0.5, 1, 2, 5, 10, 20];

const RAW = {
  id: LAB_STAGE_ID,
  lab: true,
  title: '実験室',
  goal: '手持ちの部品を自由につないで、OUT1・OUT2 の波形を見よう(判定はありません)',
  durationS: 2,
  dtS: 2e-4,
  judge: { type: 'waveform', tolerance: 0.05 },
  board: { cols: 15, rows: 13 },
  markers: [
    { label: 'OUT1', x: 12, y: 3 },
    { label: 'OUT2', x: 12, y: 8 },
  ],
  ground: { y: 12 },
  fixedParts: [
    { id: 'b1', type: 'battery', x: 0, y: 8, rot: 90, value: 9, fixed: true },
    { id: LAB_SOURCE_ID, type: 'acSource', x: 3, y: 10, rot: 90, fixed: true, params: LAB_DEFAULT_SOURCE },
  ],
  probes: [
    { kind: 'voltage', marker: 'OUT1', label: 'OUT1' },
    { kind: 'voltage', marker: 'OUT2', label: 'OUT2' },
  ],
  hints: ['部品を置いて線でつなぎ、OUT1・OUT2 につないで「出力」を押します。信号源のボタンで波の形・大きさ・速さを選べます。'],
  circuitName: '実験室',
  reference: { parts: [], wires: [] },
};

/** 実験室の面(検証済み)。 */
export const LAB_STAGE: StageDef = validateStage(RAW);

/** 盤面の固定の信号源の params を差し替える(なければ盤面はそのまま)。 */
export function withLabSource(board: BoardState, params: SourceParams): BoardState {
  if (!board.parts.some((p) => p.id === LAB_SOURCE_ID)) return board;
  return { ...board, parts: board.parts.map((p) => (p.id === LAB_SOURCE_ID ? { ...p, params: { ...params } } : p)) };
}
