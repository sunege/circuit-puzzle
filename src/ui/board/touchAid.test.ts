import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart } from '../../board/model';
import { getStage } from '../../stages';
import { CELL, partBox } from './geometry';
import type { WireGesture } from './gestureTypes';
import { aidTarget } from './touchAid';
import type { AidState } from './touchAid';

const stage = getStage(1);
const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 4, y: 3, rot: 0 });
const id = board.parts[0].id;
const state: AidState = { stage, board, shown: board, ghost: null, markerGhost: null };

/** (4,3) から、格子点 (x, y) へ引いている配線。 */
const wire = (x: number, y: number): WireGesture => ({
  kind: 'wire',
  pointerId: 1,
  from: { x: 4, y: 3 },
  start: { x: 4 * CELL, y: 3 * CELL },
  world: { x: x * CELL, y: y * CELL },
  axis: 'h',
});

describe('aidTarget', () => {
  it('ドラッグしていなければ null', () => {
    expect(aidTarget(null, state)).toBeNull();
  });

  it('配線は吸い付く先の点と、その列と行', () => {
    expect(aidTarget({ kind: 'wire', wire: wire(7, 5) }, state)).toEqual({ box: { x: 7 * CELL, y: 5 * CELL, w: 0, h: 0 }, cols: [7], rows: [5] });
  });

  it('配線が盤の外なら null', () => {
    expect(aidTarget({ kind: 'wire', wire: wire(-5, 3) }, state)).toBeNull();
  });

  it('動かしている部品は、枠と端子の列・行', () => {
    const shown = { ...board, parts: [{ ...board.parts[0], x: 6 }] };
    expect(aidTarget({ kind: 'part', partId: id }, { ...state, shown })).toEqual({ box: partBox(shown.parts[0]), cols: [6, 8], rows: [3] });
  });

  it('元のマスにいる間も出す', () => {
    expect(aidTarget({ kind: 'part', partId: id }, state)?.cols).toEqual([4, 6]);
  });

  it('置けない位置では赤い影のほうを見せる', () => {
    const ghost = { type: 'resistor', x: 9, y: 1, rot: 90, valid: false } as const;
    expect(aidTarget({ kind: 'part', partId: id }, { ...state, ghost })).toEqual({ box: partBox(ghost), cols: [9], rows: [1, 3] });
  });

  it('タグは動かしている点。置けなければ影の点', () => {
    const out = stage.markers.find((m) => !m.rail);
    if (!out) throw new Error('OUT がない');
    expect(aidTarget({ kind: 'marker', label: out.label }, state)).toMatchObject({ cols: [out.x], rows: [out.y] });
    const markerGhost = { label: out.label, x: 2, y: 1 };
    expect(aidTarget({ kind: 'marker', label: out.label }, { ...state, markerGhost })).toMatchObject({ cols: [2], rows: [1] });
  });

  it('トレイからは影がある間だけ', () => {
    expect(aidTarget({ kind: 'tray' }, state)).toBeNull();
    const ghost = { type: 'resistor', x: 2, y: 2, rot: 0, valid: true } as const;
    expect(aidTarget({ kind: 'tray' }, { ...state, ghost })).toEqual({ box: partBox(ghost), cols: [2, 4], rows: [2] });
  });
});
