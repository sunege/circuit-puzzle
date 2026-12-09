import { CATALOG, PART_TYPES } from '../board/catalog';
import { placementConflict } from '../board/layout';
import { addPart } from '../board/model';
import type { BoardState, NewPart, PartType, Rot } from '../board/model';
import { getStage } from '../stages';
import type { StageDef } from '../stages/types';
import { insideBoard } from './placement';
import type { EditResult } from './placement';
import { pushBoard } from './state';
import type { AppStore } from './state';

const ROTS: readonly number[] = [0, 90, 180, 270];

/** 交流電源を置くときの仮の起電力(params の既定) */
const DEV_AC_PARAMS = { amplitude: 5, hz: 10 };

/**
 * 開発用: 面の上限・手持ち・許される値を無視して、部品を 1 個足した盤面を返す。
 * 種類・向き・盤の外・重なり(GND レールを含む)だけは調べ、置けなければ理由を返す。
 */
export function devPlaceBoard(
  board: BoardState,
  stage: Pick<StageDef, 'board' | 'ground'>,
  type: string,
  x: number,
  y: number,
  rot: number = 0,
  value?: number,
): EditResult {
  const partType = PART_TYPES.find((t) => t === type);
  if (!partType) return { ok: false, reason: `知らない種類です: ${type}(${PART_TYPES.join(' / ')})` };
  if (!ROTS.includes(rot)) return { ok: false, reason: `向きは 0・90・180・270 のどれかです: ${rot}` };
  if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, reason: `座標は整数です: (${x}, ${y})` };
  if (value !== undefined && !(Number.isFinite(value) && value > 0)) return { ok: false, reason: `値は正の数です: ${value}` };
  const shape = { type: partType, x, y, rot: rot as Rot };
  if (!insideBoard(shape, stage.board.cols, stage.board.rows)) return { ok: false, reason: 'ボードの外には置けません' };
  const conflict = placementConflict(board, shape, undefined, stage.ground.y);
  if (conflict) return { ok: false, reason: conflict };
  const spec: NewPart = { ...shape };
  if (value !== undefined && CATALOG[partType].valueKind !== null) spec.value = value;
  if (partType === 'acSource') spec.params = { ...DEV_AC_PARAMS };
  return { ok: true, board: addPart(board, spec) };
}

/** 開発用(window.__cp.place): 今の盤に部品を 1 個足す(履歴に 1 件)。置けなければ console に理由を出す。 */
export function devPlace(store: AppStore, type: string, x: number, y: number, rot: number = 0, value?: number): void {
  const play = store.getState().play;
  if (!play) {
    console.warn('__cp.place: プレイ画面ではありません');
    return;
  }
  const r = devPlaceBoard(play.history.present, getStage(play.stageId), type, x, y, rot, value);
  if (!r.ok) {
    console.warn(`__cp.place: 置けません — ${r.reason}`);
    return;
  }
  pushBoard(store, r.board);
}
