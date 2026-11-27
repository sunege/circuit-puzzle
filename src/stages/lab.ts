// 実験室(T72): 目標なしで自由に組んで波形を見る面。allStages() には入れない。
import type { BoardState, PlacedPart } from '../board/model';
import type { SourceParams } from '../sim/types';
import type { StageDef } from './types';
import { validateStage } from './validate';

export const LAB_STAGE_ID = 900;

/** 実験室の測定点の最大数(T90)。 */
export const LAB_MAX_PROBES = 3;

/** 信号源の初期値。 */
export const LAB_DEFAULT_SOURCE: SourceParams = { wave: 'sine', amplitude: 5, hz: 1 };

/** 信号源の波の形・大きさ(V)・速さ(Hz)の選べる値。 */
export const LAB_AMPLITUDES: readonly number[] = [1, 2, 5, 9];
export const LAB_HZS: readonly number[] = [0.5, 1, 2, 5, 10, 20];

const RAW = {
  id: LAB_STAGE_ID,
  lab: true,
  title: '実験室',
  goal: '部品を自由につないで、測定点の波形を見よう(判定はありません)。電池と信号源もトレイから置けます',
  durationS: 2,
  dtS: 2e-4,
  judge: { type: 'waveform', tolerance: 0.05 },
  board: { cols: 15, rows: 13 },
  markers: [
    { label: 'OUT1', x: 12, y: 3 },
    { label: 'OUT2', x: 12, y: 8 },
    { label: 'OUT3', x: 12, y: 10 },
  ],
  ground: { y: 12 },
  fixedParts: [],
  probes: [
    { kind: 'voltage', marker: 'OUT1', label: 'OUT1' },
    { kind: 'voltage', marker: 'OUT2', label: 'OUT2' },
    { kind: 'voltage', marker: 'OUT3', label: 'OUT3' },
  ],
  hints: ['部品を置いて線でつなぎ、測定点につないで「出力」を押します。電池と信号源もトレイから置けます。信号源を選んで「設定」で、波の形・大きさ・速さを変えられます。'],
  circuitName: '実験室',
  reference: { parts: [], wires: [] },
};

/** 実験室の面(検証済み)。 */
export const LAB_STAGE: StageDef = validateStage(RAW);

/** 実験室の初めの盤面(保存がないとき): 電池 9 V と信号源。どちらもふつうの部品(動かす・消す・値を変える・設定ができる)。 */
export function labInitialBoard(): BoardState {
  return {
    parts: [
      { id: 'p1', type: 'battery', x: 0, y: 8, rot: 90, value: 9 },
      { id: 'p2', type: 'acSource', x: 3, y: 10, rot: 90, params: { ...LAB_DEFAULT_SOURCE } },
    ],
    wires: [],
    markerOff: ['OUT3'], // 初めの測定点は OUT1・OUT2 の 2 つ(T90)
  };
}

/**
 * 古い実験室の盤面(T72〜T88: 固定の電池 b1・信号源 v1)を、ふつうの部品の盤面に移す。
 * b1・v1 の `fixed` を外し、v1 の params は source(古いセーブの `lab.source`)があればそれにする。変わらなければ同じ参照。
 */
export function migrateLabBoard(board: BoardState, source?: SourceParams): BoardState {
  let changed = board.markerOff === undefined; // T89 より前の保存: 測定点は OUT1・OUT2 の 2 つ(T90)
  const parts = board.parts.map((p): PlacedPart => {
    const old = (p.id === 'b1' && p.type === 'battery') || (p.id === 'v1' && p.type === 'acSource');
    if (!old || !p.fixed) return p;
    changed = true;
    const { fixed: _fixed, ...rest } = p;
    return p.id === 'v1' && source ? { ...rest, params: { ...source } } : rest;
  });
  return changed ? { ...board, parts, markerOff: board.markerOff ?? ['OUT3'] } : board;
}
