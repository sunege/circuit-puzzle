import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../../board/model';
import { getStage } from '../../stages';
import { movableMarkerLabels } from '../../stages/fixtures';
import { stageMarkers } from '../../stages/types';
import { pickTarget } from '../hit';
import { CELL } from './geometry';
import { markerTagRect } from './labels';
import { hitMarkerTag } from './markerHit';

describe('hitMarkerTag(T88)', () => {
  // 面 3「電圧を分ける」(id 2)の OUT は動かせる
  const stage = getStage(2);
  const board = withFixedParts(stage.fixedParts, { parts: [], wires: [] });
  const markers = stageMarkers(stage, board);
  const movable = movableMarkerLabels(stage);
  const out = markers.find((m) => m.label === 'OUT');
  if (!out) throw new Error('OUT がない');
  const tag = markerTagRect(out, markers);
  const center = { x: (tag.x0 + tag.x1) / 2, y: (tag.y0 + tag.y1) / 2 };

  it('動かせる OUT のタグの上の押し下げは移動(ラベルを返す)', () => {
    expect(movable.has('OUT')).toBe(true);
    for (const scale of [0.6, 1, 2]) expect(hitMarkerTag(markers, movable, center.x, center.y, scale)).toBe('OUT');
    // 印(⠿)のある、点から遠い側の端も
    expect(hitMarkerTag(markers, movable, tag.x1 - 6, center.y, 1)).toBe('OUT');
  });

  it('点の上の押し下げは配線(タグではなく接続点)', () => {
    const p = { x: out.x * CELL, y: out.y * CELL };
    for (const scale of [0.6, 1, 2]) {
      expect(hitMarkerTag(markers, movable, p.x, p.y, scale)).toBeNull();
      expect(hitMarkerTag(markers, movable, p.x + 4, p.y - 3, scale)).toBeNull();
    }
    expect(pickTarget(board, markers, p.x, p.y, 1, { selectedId: null, armed: false })).toEqual({ kind: 'point', point: { x: out.x, y: out.y } });
  });

  it('点より下・タグから離れた所は当たらない', () => {
    expect(hitMarkerTag(markers, movable, center.x, out.y * CELL + 6, 1)).toBeNull();
    expect(hitMarkerTag(markers, movable, tag.x1 + 30, center.y, 1)).toBeNull();
  });

  it('動かせない OUT(面 12「半分だけ通す」id 8)のタグは移動にならない', () => {
    const s8 = getStage(8);
    const m8 = stageMarkers(s8);
    const o8 = m8.find((m) => m.label === 'OUT');
    if (!o8) throw new Error('OUT がない');
    const t8 = markerTagRect(o8, m8);
    expect(movableMarkerLabels(s8).has('OUT')).toBe(false);
    expect(hitMarkerTag(m8, movableMarkerLabels(s8), (t8.x0 + t8.x1) / 2, (t8.y0 + t8.y1) / 2, 1)).toBeNull();
  });
});
