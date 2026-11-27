import { describe, expect, it } from 'vitest';
import { addPart, addWire, EMPTY_BOARD, terminalPositions } from '../board/model';
import type { BoardState } from '../board/model';
import { moveMarker } from '../board/markers';
import { getStage } from '../stages';
import { stageMarkers } from '../stages/types';
import { coachPlan, coachStep, coachWire } from './coach';

const stage = getStage(1);
const markers = stageMarkers(stage);
const out = stage.markers[0];
const gy = stage.ground.y;

// 縦置き(rot 90)の電池。基準点 (6,8)。端子の位置は rot で決まる
const withBattery = (rot: 0 | 90 | 180 | 270): BoardState => addPart(EMPTY_BOARD, { type: 'battery', x: 6, y: 8, rot, value: 1.5 });

describe('coachStep', () => {
  it('電池がなければ place', () => {
    expect(coachStep(stage, EMPTY_BOARD, markers)).toBe('place');
  });

  it('電池があって配線がなければ wire', () => {
    expect(coachStep(stage, withBattery(90), markers)).toBe('wire');
  });

  it('+ だけ OUT につながっても、− が GND につながるまでは wire', () => {
    const b = withBattery(90);
    const c = coachWire(stage, b, markers);
    expect(c?.to).toEqual({ x: out.x, y: out.y });
    const half = addWire(b, c!.from, c!.to);
    expect(coachStep(stage, half, markers)).toBe('wire');
    const next = coachWire(stage, half, markers);
    expect(next?.to.y).toBe(gy);
  });

  it('どちらもつながれば run、出力したら null', () => {
    const b = withBattery(90);
    const c1 = coachWire(stage, b, markers)!;
    const b1 = addWire(b, c1.from, c1.to);
    const c2 = coachWire(stage, b1, markers)!;
    const b2 = addWire(b1, c2.from, c2.to);
    expect(coachStep(stage, b2, markers)).toBe('run');
    expect(coachWire(stage, b2, markers)).toBeNull();
    expect(coachStep(stage, b2, markers, true)).toBeNull();
  });

  it('coach のない面では null', () => {
    expect(coachStep(getStage(2), EMPTY_BOARD, stageMarkers(getStage(2)))).toBeNull();
  });
});

describe('coachWire', () => {
  it('電池を逆向きに置いても + の端子から OUT への線を示す', () => {
    for (const rot of [0, 90, 180, 270] as const) {
      const b = withBattery(rot);
      const pos = terminalPositions(b.parts[0]).find((q) => q.name === 'pos')!;
      const c = coachWire(stage, b, markers)!;
      expect(c.from).toEqual({ x: pos.x, y: pos.y });
      expect(c.to).toEqual({ x: out.x, y: out.y });
    }
  });

  it('OUT を動かすと、動かした位置を指す(T88)', () => {
    const to = { x: out.x - 1, y: out.y - 2 };
    const b = moveMarker(withBattery(90), out.label, to, out);
    expect(coachWire(stage, b, stageMarkers(stage, b))?.to).toEqual(to);
  });

  it('coachPlan は L 字の線分を返す', () => {
    const b = withBattery(90);
    const plan = coachPlan(b, coachWire(stage, b, markers)!);
    expect(plan.length).toBeGreaterThanOrEqual(1);
    expect(plan[plan.length - 1].to).toEqual({ x: out.x, y: out.y });
  });
});
