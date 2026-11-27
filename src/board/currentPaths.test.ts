import { describe, expect, it } from 'vitest';
import { currentPaths } from './currentPaths';
import { addPart, EMPTY_BOARD } from './model';
import type { SegmentFlow } from './wireFlow';

const seg = (wireId: string, x0: number, y0: number, x1: number, y1: number, amps: number): SegmentFlow => ({
  wireId,
  from: { x: x0, y: y0 },
  to: { x: x1, y: y1 },
  amps,
});

// 抵抗 a (0,0) b (2,0)。配線は (2,0) から右へ
const board = addPart(EMPTY_BOARD, { type: 'resistor', x: 0, y: 0, rot: 0, value: 100 });

describe('currentPaths', () => {
  it('直列の 3 区間は 1 本の道になる', () => {
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, 0.01), seg('w2', 4, 0, 4, 2, 0.01), seg('w3', 4, 2, 6, 2, 0.01)], board, []);
    expect(paths).toHaveLength(1);
    expect(paths[0].segments).toHaveLength(3);
    expect(paths[0].amps).toBeCloseTo(0.01);
  });

  it('向きは最初の区間にそろえ、逆向きの区間は反転する', () => {
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, 0.01), seg('w2', 4, 2, 4, 0, -0.01)], board, []);
    expect(paths).toHaveLength(1);
    const [a, b] = paths[0].segments;
    expect(a.from).toEqual({ x: 2, y: 0 });
    expect(b.from).toEqual({ x: 4, y: 0 });
    expect(b.to).toEqual({ x: 4, y: 2 });
    expect(b.amps).toBeCloseTo(0.01);
  });

  it('流れが逆なら amps は負', () => {
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, -0.02), seg('w2', 4, 0, 4, 2, -0.02)], board, []);
    expect(paths[0].amps).toBeCloseTo(-0.02);
  });

  it('入力の並びが順不同でもつながる', () => {
    const paths = currentPaths([seg('w2', 4, 0, 4, 2, 0.01), seg('w1', 2, 0, 4, 0, 0.01), seg('w3', 4, 2, 6, 2, 0.01)], board, []);
    expect(paths).toHaveLength(1);
    expect(paths[0].segments).toHaveLength(3);
  });

  it('分かれ道では道が分かれる', () => {
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, 0.03), seg('w2', 4, 0, 6, 0, 0.01), seg('w3', 4, 0, 4, 2, 0.02)], board, []);
    expect(paths).toHaveLength(3);
  });

  it('端子のある点では分ける', () => {
    // (4,0) に抵抗の端子を置く
    const b = addPart(board, { type: 'resistor', x: 4, y: 0, rot: 0, value: 100 });
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, 0.01), seg('w2', 2, 2, 4, 0, 0.01)], b, []);
    expect(paths).toHaveLength(2);
  });

  it('マーカーのある点では分ける', () => {
    const paths = currentPaths([seg('w1', 2, 0, 4, 0, 0.01), seg('w2', 4, 0, 6, 0, 0.01)], board, [{ label: 'OUT', x: 4, y: 0 }]);
    expect(paths).toHaveLength(2);
  });

  it('GND レールの区間は道にしない', () => {
    const paths = currentPaths([seg('rail', 0, 4, 1, 4, 0.01), seg('w1', 2, 0, 4, 0, 0.01)], board, []);
    expect(paths).toHaveLength(1);
    expect(paths[0].segments[0].wireId).toBe('w1');
  });
});
