import { describe, expect, it } from 'vitest';
import { allStages, getStage } from '../stages';
import { canLanes, laneBoxes, laneMinHeight, laneOrder, LANE_LAYOUT } from './laneModel';

describe('canLanes', () => {
  it('いまの全部の面で id 129 だけが対象', () => {
    expect(allStages().filter(canLanes).map((s) => s.id)).toEqual([129]);
  });

  it('実験室・単元・自作の面と、電圧と電流を混ぜた面は対象外', () => {
    const stage = getStage(129);
    expect(canLanes({ ...stage, lab: true })).toBe(false);
    expect(canLanes({ ...stage, lesson: true })).toBe(false);
    expect(canLanes({ ...stage, custom: true })).toBe(false);
    expect(canLanes({ ...stage, probes: stage.probes.slice(0, 2) })).toBe(false);
    expect(canLanes({ ...stage, probes: [...stage.probes, { kind: 'current', fixedPartId: 'v1', label: 'I' }] })).toBe(false);
  });
});

describe('段の割り付け', () => {
  it('段の順は盤のマーカーの上から順(id 129 は OUT3・OUT2・OUT1)', () => {
    const stage = getStage(129);
    expect(laneOrder(stage).map((p) => stage.probes[p].label)).toEqual(['OUT3', 'OUT2', 'OUT1']);
  });

  it('段は等しい高さで、間は 6 px、下に時間軸が残る', () => {
    const boxes = laneBoxes(3, 200, LANE_LAYOUT.top);
    const heights = boxes.map((b) => b.bottom - b.top);
    expect(heights[0]).toBeCloseTo(heights[2]);
    expect(boxes[1].top - boxes[0].bottom).toBeCloseTo(6);
    expect(boxes[2].bottom).toBeCloseTo(200 - LANE_LAYOUT.axis);
  });

  it('laneMinHeight の高さなら、どの段も 40 px', () => {
    const [b] = laneBoxes(3, laneMinHeight(3), LANE_LAYOUT.top);
    expect(b.bottom - b.top).toBeCloseTo(40);
  });
});
