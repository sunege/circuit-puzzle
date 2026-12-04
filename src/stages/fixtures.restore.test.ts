import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD } from '../board/model';
import type { BoardState, PlacedPart } from '../board/model';
import { saveStageBoard, createInitialSave } from '../game/progress';
import { createAppStore, gotoStage } from '../ui/state';
import { isStaleBoard, restoreFixtures } from './fixtures';
import { getStage } from './index';
import { withStageFixtures } from './types';

// 面の作り直しのあと、古い保存の盤から固定部品が残らないこと(T201)

/** 旧 id 83「音量つまみ」の盤(固定の q1・q2、マイクの値が違う)に、プレイヤーの可変抵抗を足したもの。今の id 83 は「ダイオードなしでひずみを取る」(q1・q2 は固定にない)。 */
function oldBoard(): BoardState {
  const stage = getStage(83);
  const v1 = stage.fixedParts.find((f) => f.id === 'v1');
  if (!v1) throw new Error('v1 がない');
  if (!v1.params) throw new Error('v1 に params がない');
  const stale: PlacedPart = { ...v1, params: { ...v1.params, amplitude: 0.3 }, fixed: true };
  const q1: PlacedPart = { id: 'q1', type: 'npn', x: 5, y: 7, rot: 0, fixed: true };
  const q2: PlacedPart = { id: 'q2', type: 'pnp', x: 5, y: 9, rot: 0, fixed: true };
  const pot: PlacedPart = { id: 'pot1', type: 'pot', x: 6, y: 4, rot: 0 };
  const parts: PlacedPart[] = [...stage.fixedParts.map((f) => (f.id === 'v1' ? stale : f)), q1, q2, pot];
  return { parts, wires: [] };
}

/** 旧 id 84 のボス(v1・b1・b2・sp1 だけが固定)の盤に、プレイヤーのトランジスタと配線を足したもの。 */
function oldBossBoard(): BoardState {
  const stage = getStage(84);
  const keep = ['v1', 'b1', 'b2', 'sp1'];
  const fixedOnly = stage.fixedParts.filter((f) => keep.includes(f.id));
  const q: PlacedPart = { id: 'q9', type: 'npn', x: 6, y: 5, rot: 0 };
  return { parts: [...fixedOnly, q], wires: [{ id: 'w2', from: { x: 2, y: 10 }, to: { x: 5, y: 10 } }] };
}

describe('restoreFixtures の古い盤の掃除', () => {
  it('面にない固定部品を消し、固定部品の中身を面の定義に戻す', () => {
    const stage = getStage(83);
    const fixed = restoreFixtures(stage, oldBoard());
    expect(fixed.parts.some((p) => p.id === 'q1' || p.id === 'q2')).toBe(false);
    expect(fixed.parts.some((p) => p.id === 'pot1')).toBe(true);
    const v1 = fixed.parts.find((p) => p.id === 'v1');
    const def = stage.fixedParts.find((p) => p.id === 'v1');
    expect(v1?.params).toEqual(def?.params);
  });

  it('isStaleBoard: 古い盤は true、想定解の盤・空の盤は false', () => {
    const stage = getStage(83);
    expect(isStaleBoard(stage, oldBoard())).toBe(true);
    expect(isStaleBoard(stage, withStageFixtures(stage, stage.reference))).toBe(false);
    expect(isStaleBoard(stage, EMPTY_BOARD)).toBe(true); // 固定部品が欠けている
    const wrongType: BoardState = { parts: [{ id: 'b1', type: 'resistor', x: 0, y: 0, rot: 0, fixed: true }], wires: [] };
    expect(isStaleBoard(stage, wrongType)).toBe(true);
  });

  it('面の定義どおりの盤は同じ参照', () => {
    const stage = getStage(83);
    const board = withStageFixtures(stage, EMPTY_BOARD);
    expect(restoreFixtures(stage, board)).toBe(board);
  });

  it('gotoStage は古い保存の盤を使わず初めの盤から始める', () => {
    const store = createAppStore();
    store.setState((s) => ({ ...s, save: saveStageBoard(createInitialSave(), 83, oldBoard()) }));
    gotoStage(store, 83);
    const play = store.getState().play;
    expect(play?.restored).toBe(false);
    const parts = play?.history.present.parts ?? [];
    expect(parts.some((p) => p.id === 'q1' || p.id === 'pot1')).toBe(false);
  });

  it('固定部品が欠けた旧ボスの盤も古い盤とみなす', () => {
    const stage = getStage(84);
    expect(isStaleBoard(stage, oldBossBoard())).toBe(true);
    expect(isStaleBoard(stage, withStageFixtures(stage, stage.reference))).toBe(false);
    const store = createAppStore();
    store.setState((s) => ({ ...s, save: saveStageBoard(createInitialSave(), 84, oldBossBoard()) }));
    gotoStage(store, 84);
    const play = store.getState().play;
    expect(play?.restored).toBe(false);
    expect(play?.history.present.parts.some((p) => p.id === 'q9')).toBe(false);
  });
});
